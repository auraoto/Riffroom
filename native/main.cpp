#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#define _WIN32_WINNT 0x0A00
#define NTDDI_VERSION 0x0A000002
#include <windows.h>
#include <dwmapi.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <wrl.h>
#include <atomic>
#include <string>
#include <cwchar>
#ifdef __MINGW32__
// Give Clang access to the UUIDs on the generated COM interfaces.
#undef __uuidof
#undef MIDL_INTERFACE
#define MIDL_INTERFACE(id) struct __declspec(uuid(id))
#endif
#include <WebView2.h>
#include "bridge.hpp"
int runMcp();

using Microsoft::WRL::ComPtr;
namespace {
constexpr wchar_t home[] = L"https://riffroom.local/index.html";
HWND window{};
ComPtr<ICoreWebView2Environment> environment;
ComPtr<ICoreWebView2Controller> controller;
ComPtr<ICoreWebView2> web;

// A reference-counted WebView2 event or completion handler for LLVM-MinGW.
template<class Interface, class Method, class F> class Handler;
template<class I, class F, class... Args>
class Handler<I, HRESULT (STDMETHODCALLTYPE I::*)(Args...), F> final : public I {
    std::atomic<ULONG> refs{1};
    F fn;
public:
    explicit Handler(F f) : fn(f) {}
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id, void** result) override {
        if (!result) return E_POINTER;
        *result = nullptr;
        if (id != IID_IUnknown && id != __uuidof(I)) return E_NOINTERFACE;
        *result = static_cast<I*>(this);
        AddRef();
        return S_OK;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return ++refs; }
    ULONG STDMETHODCALLTYPE Release() override {
        auto n = --refs;
        if (!n) delete this;
        return n;
    }
    HRESULT STDMETHODCALLTYPE Invoke(Args... args) override { return fn(args...); }
};
template<class I, class F>
ComPtr<I> callback(F fn) {
    ComPtr<I> result;
    result.Attach(new Handler<I,decltype(&I::Invoke),F>(fn));
    return result;
}
void error(const wchar_t* text, HRESULT hr) {
    if (!window) return;
    wchar_t code[48];
    swprintf_s(code,L"\n\nHRESULT 0x%08lX",static_cast<unsigned long>(hr));
    MessageBoxW(window,(std::wstring(text)+code).c_str(),L"Riffroom",MB_ICONERROR);
    PostMessageW(window,WM_CLOSE,0,0);
}
void resize() {
    if (!controller) return;
    RECT rect{};
    GetClientRect(window,&rect);
    controller->put_Bounds(rect);
}

// Serve the embedded studio from memory under a stable origin for localStorage.
HRESULT reply(ICoreWebView2*,ICoreWebView2WebResourceRequestedEventArgs* args) {
    ComPtr<ICoreWebView2WebResourceRequest> req;
    LPWSTR uri = nullptr;
    if (FAILED(args->get_Request(&req)) || FAILED(req->get_Uri(&uri))) return E_FAIL;
    bool valid = uri && wcscmp(uri,home)==0;
    CoTaskMemFree(uri);
    ComPtr<IStream> stream;
    if (valid) {
        auto res = FindResourceW(nullptr,MAKEINTRESOURCEW(101),RT_RCDATA);
        if (!res) return E_FAIL;
        auto bytes = static_cast<const BYTE*>(LockResource(LoadResource(nullptr,res)));
        if (!bytes) return E_FAIL;
        stream.Attach(SHCreateMemStream(bytes,SizeofResource(nullptr,res)));
        if (!stream) return E_OUTOFMEMORY;
    }
    ComPtr<ICoreWebView2WebResourceResponse> response;
    HRESULT hr=environment->CreateWebResourceResponse(stream.Get(),valid?200:404,valid?L"OK":L"Not Found",
        L"Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n",&response);
    return FAILED(hr) ? hr : args->put_Response(response.Get());
}

// Called only on the window thread. Nonblocking I/O keeps playback and
// WebView2 responsive. A connection carries one newline-framed request.
class StudioPipe {
    bridge::Pipe pipe;
    enum Phase { idle, receiving, processing, sending, draining } phase=idle;
    std::string input,output;
    size_t sent=0;
    ULONGLONG deadline=0;
    unsigned long long counter=0;
    std::wstring prefix;
    void reset(){
        DisconnectNamedPipe(pipe.value);
        phase=idle;
        input.clear();output.clear();sent=0;
    }
public:
    static constexpr UINT timer=72;
    void disable(){
        KillTimer(window,timer);
        if(pipe.value!=INVALID_HANDLE_VALUE){reset();pipe.close();}
    }
    void enable(){
        if(pipe.value!=INVALID_HANDLE_VALUE)return;
        pipe.value=CreateNamedPipeW(bridge::name(),PIPE_ACCESS_DUPLEX|FILE_FLAG_FIRST_PIPE_INSTANCE,
            PIPE_TYPE_BYTE|PIPE_READMODE_BYTE|PIPE_NOWAIT|PIPE_REJECT_REMOTE_CLIENTS,
            1,65536,65536,1000,nullptr);
        if(pipe.value==INVALID_HANDLE_VALUE || !SetTimer(window,timer,25,nullptr)){
            disable();web->PostWebMessageAsString(L"mcp:error");return;
        }
        web->PostWebMessageAsString(L"mcp:ready");
    }
    void receive(const std::wstring& msg){
        if(msg==L"mcp:info"){
            const auto response=L"mcp:path:"+bridge::imagePath(GetCurrentProcess());
            web->PostWebMessageAsString(response.c_str());
        }
        else if(msg==L"mcp:on")enable();
        else if(msg==L"mcp:off")disable();
        else if(phase==processing && msg.starts_with(prefix)){
            output=bridge::utf8(msg.substr(prefix.size()))+"\n";
            if(output.size()>bridge::limit)output="{\"error\":\"Project exceeds 2 MiB. Request a single part.\"}\n";
            phase=sending;
        }
    }
    void poll(){
        auto h=pipe.value;
        if(!web||h==INVALID_HANDLE_VALUE)return;
        if(phase==idle){
            if(!ConnectNamedPipe(h,nullptr)){
                auto err=GetLastError();
                if(err==ERROR_PIPE_LISTENING)return;
                if(err!=ERROR_PIPE_CONNECTED){reset();return;}
            }
            ULONG pid=0;
            if(!GetNamedPipeClientProcessId(h,&pid)||!bridge::sameImage(pid)){reset();return;}
            phase=receiving;
            deadline=GetTickCount64()+12000;
        }
        DWORD available=0;
        if(GetTickCount64()>deadline||!PeekNamedPipe(h,nullptr,0,nullptr,&available,nullptr)){reset();return;}
        if(phase==receiving && available){
            char chunk[65536]; DWORD n=0;
            if(!ReadFile(h,chunk,sizeof(chunk),&n,nullptr)){reset();return;}
            input.append(chunk,n);
            if(input.size()>bridge::limit){reset();return;}
            if(input.ends_with('\n')){
                prefix=L"mcp:"+std::to_wstring(++counter)+L":";
                phase=processing;
                const auto message=prefix+bridge::wide(input);
                if(FAILED(web->PostWebMessageAsString(message.c_str())))reset();
            }
        }
        if(phase==sending){
            DWORD n=0;
            if(!WriteFile(h,output.data()+sent,DWORD(output.size()-sent),&n,nullptr)){reset();return;}
            sent+=n;
            if(sent==output.size())phase=draining;
        }
    }
} studioPipe;

HRESULT setup() {
    HRESULT hr=controller->get_CoreWebView2(&web);
    if (FAILED(hr)) return hr;
    ComPtr<ICoreWebView2Settings> settings;
    if (SUCCEEDED(web->get_Settings(&settings))) {
        settings->put_AreDefaultContextMenusEnabled(FALSE);
        settings->put_IsStatusBarEnabled(FALSE);
        settings->put_AreDevToolsEnabled(FALSE);
        settings->put_AreHostObjectsAllowed(FALSE);
        settings->put_IsWebMessageEnabled(TRUE);
    }
    EventRegistrationToken token{};
    auto theme=callback<ICoreWebView2WebMessageReceivedEventHandler>(
        [](ICoreWebView2*,ICoreWebView2WebMessageReceivedEventArgs* e) {
            LPWSTR source=nullptr, message=nullptr;
            if (SUCCEEDED(e->get_Source(&source)) && source && !wcscmp(source,home) &&
                SUCCEEDED(e->TryGetWebMessageAsString(&message)) && message) {
                studioPipe.receive(message);
                BOOL dark=!wcscmp(message,L"theme:dark");
                if (dark || !wcscmp(message,L"theme:light"))
                    DwmSetWindowAttribute(window,20,&dark,sizeof(dark)); // DWMWA_USE_IMMERSIVE_DARK_MODE
            }
            CoTaskMemFree(message);
            CoTaskMemFree(source);
            return S_OK;
        });
    web->add_WebMessageReceived(theme.Get(),&token);
    auto filter=callback<ICoreWebView2WebResourceRequestedEventHandler>(reply);
    hr=web->add_WebResourceRequested(filter.Get(),&token);
    if (FAILED(hr)) return hr;
    hr=web->AddWebResourceRequestedFilter(L"https://riffroom.local/*",COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
    if (FAILED(hr)) return hr;

    auto navigation=callback<ICoreWebView2NavigationStartingEventHandler>(
        [](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* e) {
            LPWSTR url=nullptr;
            e->get_Uri(&url);
            if (!url || wcscmp(url,home)) e->put_Cancel(TRUE);
            else studioPipe.disable();
            CoTaskMemFree(url);
            return S_OK;
        });
    hr=web->add_NavigationStarting(navigation.Get(),&token);
    if (FAILED(hr)) return hr;
    auto links=callback<ICoreWebView2NewWindowRequestedEventHandler>(
        [](ICoreWebView2*,ICoreWebView2NewWindowRequestedEventArgs* e) {
            e->put_Handled(TRUE);
            LPWSTR url=nullptr;
            e->get_Uri(&url);
            if (url && (!wcscmp(url,L"https://github.com/nbrosowsky/tonejs-instruments") ||
                        !wcscmp(url,L"https://creativecommons.org/licenses/by/3.0/")))
                ShellExecuteW(window,L"open",url,nullptr,nullptr,SW_SHOWNORMAL);
            CoTaskMemFree(url);
            return S_OK;
        });
    hr=web->add_NewWindowRequested(links.Get(),&token);
    if (FAILED(hr)) return hr;
    resize();
    controller->put_IsVisible(TRUE);
    if (GetForegroundWindow()==window)
        controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
    return web->Navigate(home);
}

HRESULT controllerReady(HRESULT result,ICoreWebView2Controller* created) {
    if (!window) return S_OK;
    if (SUCCEEDED(result) && created) {
        controller=created;
        result=setup();
    } else if (SUCCEEDED(result)) result=E_FAIL;
    if (FAILED(result)) error(L"Could not open Riffroom.",result);
    return S_OK;
}
HRESULT environmentReady(HRESULT result,ICoreWebView2Environment* created) {
    if (!window) return S_OK;
    if (SUCCEEDED(result) && created) {
        environment=created;
        auto ready=callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(controllerReady);
        result=environment->CreateCoreWebView2Controller(window,ready.Get());
    } else if (SUCCEEDED(result)) result=E_FAIL;
    if (FAILED(result)) error(L"Check your Microsoft Edge WebView2 Runtime installation.",result);
    return S_OK;
}
// Use a unique directory per process so concurrent launches never replace
// a loaded file. Keep the module alive until WebView2 has shut down.
struct EmbeddedLoader {
    std::wstring folder, path;
    HMODULE module=nullptr;
    using Create=decltype(&CreateCoreWebView2EnvironmentWithOptions);
    Create create=nullptr;
    HRESULT load(const std::wstring& base) {
        auto res=FindResourceW(nullptr,MAKEINTRESOURCEW(102),RT_RCDATA);
        if(!res)return HRESULT_FROM_WIN32(GetLastError());
        const auto size=SizeofResource(nullptr,res);
        const auto data=LockResource(LoadResource(nullptr,res));
        if(!data || !size)return E_FAIL;
        if(!CreateDirectoryW(base.c_str(),nullptr) && GetLastError()!=ERROR_ALREADY_EXISTS)
            return HRESULT_FROM_WIN32(GetLastError());
        GUID id{};
        wchar_t name[40]{};
        if(FAILED(CoCreateGuid(&id)) || !StringFromGUID2(id,name,40))return E_FAIL;
        const auto dir=base+L"\\Loader-"+name;
        if(!CreateDirectoryW(dir.c_str(),nullptr))return HRESULT_FROM_WIN32(GetLastError());
        folder=dir;
        const auto dll=folder+L"\\WebView2Loader.dll";
        HANDLE file=CreateFileW(dll.c_str(),GENERIC_WRITE,0,nullptr,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,nullptr);
        if(file==INVALID_HANDLE_VALUE)return HRESULT_FROM_WIN32(GetLastError());
        path=dll;
        DWORD written=0;
        const BOOL ok=WriteFile(file,data,size,&written,nullptr);
        CloseHandle(file);
        if(!ok || written!=size)return E_FAIL;
        module=LoadLibraryExW(path.c_str(),nullptr,LOAD_LIBRARY_SEARCH_SYSTEM32);
        if(!module)return HRESULT_FROM_WIN32(GetLastError());
        create=reinterpret_cast<Create>(GetProcAddress(module,"CreateCoreWebView2EnvironmentWithOptions"));
        return create?S_OK:E_NOINTERFACE;
    }
    ~EmbeddedLoader(){
        if(module)FreeLibrary(module);
        if(!path.empty())DeleteFileW(path.c_str());
        if(!folder.empty())RemoveDirectoryW(folder.c_str());
    }
};
void start(EmbeddedLoader& loader) {
    PWSTR local=nullptr;
    HRESULT hr=SHGetKnownFolderPath(FOLDERID_LocalAppData,KF_FLAG_CREATE,nullptr,&local);
    if (FAILED(hr)) {error(L"The Windows profile folder is unavailable.",hr);return;}
    const auto base=std::wstring(local)+L"\\Riffroom";
    CoTaskMemFree(local);
    hr=loader.load(base);
    if(FAILED(hr)){error(L"Unable to unpack the embedded WebView2 loader.",hr);return;}
    const auto dir=base+L"\\Profile";
    auto ready=callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(environmentReady);
    hr=loader.create(nullptr,dir.c_str(),nullptr,ready.Get());
    if (FAILED(hr)) error(L"Install Microsoft Edge WebView2 Runtime to run Riffroom.",hr);
}
LRESULT CALLBACK windowProc(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp) {
    switch (msg) {
    case WM_TIMER:
        if(wp==StudioPipe::timer)studioPipe.poll();
        return 0;
    case WM_SIZE:
        if (controller) {
            controller->put_IsVisible(wp!=SIZE_MINIMIZED);
            if (wp!=SIZE_MINIMIZED) resize();
        }
        return 0;
    case WM_MOVE:
        if (controller) controller->NotifyParentWindowPositionChanged();
        return 0;
    case WM_GETMINMAXINFO:
        reinterpret_cast<MINMAXINFO*>(lp)->ptMinTrackSize={520,520};
        return 0;
    case WM_DPICHANGED: {
        auto r=reinterpret_cast<RECT*>(lp);
        SetWindowPos(hwnd,nullptr,r->left,r->top,r->right-r->left,r->bottom-r->top,SWP_NOZORDER|SWP_NOACTIVATE);
        return 0;
    }
    case WM_SETFOCUS:
        if (controller) controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        return 0;
    case WM_DESTROY:
        studioPipe.disable();
        window=nullptr;
        if (controller) controller->Close();
        web.Reset();controller.Reset();environment.Reset();
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(hwnd,msg,wp,lp);
}
} // namespace

int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,LPWSTR args,int show) {
    if(args && !wcscmp(args,L"--mcp"))return runMcp();
    if (FAILED(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED))) return 1;
    WNDCLASSW cls{};
    cls.hInstance=instance;
    cls.lpszClassName=L"RiffroomWindow";
    cls.lpfnWndProc=windowProc;
    cls.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(1));
    cls.hCursor=LoadCursorW(nullptr,IDC_ARROW);
    cls.hbrBackground=reinterpret_cast<HBRUSH>(COLOR_WINDOW+1);
    if (!RegisterClassW(&cls)) {CoUninitialize();return 1;}
    RECT area{};
    SystemParametersInfoW(SPI_GETWORKAREA,0,&area,0);
    int w=MulDiv(1360,GetDpiForSystem(),96),h=MulDiv(946,GetDpiForSystem(),96);
    bool maximize=area.right-area.left<=w || area.bottom-area.top<=h;
    window=CreateWindowExW(0,cls.lpszClassName,L"Riffroom 1.2",WS_OVERLAPPEDWINDOW|WS_CLIPCHILDREN,
        CW_USEDEFAULT,CW_USEDEFAULT,w,h,nullptr,nullptr,instance,nullptr);
    if (!window) {CoUninitialize();return 1;}
    ShowWindow(window,maximize && show==SW_SHOWNORMAL?SW_SHOWMAXIMIZED:show);
    EmbeddedLoader loader;
    start(loader);
    MSG msg{};
    while (GetMessageW(&msg,nullptr,0,0)>0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    CoUninitialize();
    return 0;
}
