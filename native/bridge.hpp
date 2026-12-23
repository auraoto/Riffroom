#pragma once
#include <string>
#include <vector>

// The GUI and its stdio adapter must run from the same executable in this
// Windows session. Never grant impersonation rights to the pipe server.
namespace bridge {
constexpr DWORD limit=2*1024*1024;
inline std::wstring imagePath(HANDLE process){
    wchar_t file[32768];
    DWORD size=32768;
    return QueryFullProcessImageNameW(process,0,file,&size)?std::wstring(file,size):L"";
}
inline bool sameImage(ULONG pid){
    HANDLE p=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,FALSE,pid);
    if(!p)return false;
    auto path=imagePath(p);
    CloseHandle(p);
    return !path.empty() && path==imagePath(GetCurrentProcess());
}
inline const wchar_t* name(){
    static const std::wstring path=[](){
        DWORD session=0;
        ProcessIdToSessionId(GetCurrentProcessId(),&session);
        const auto id=std::hash<std::wstring>{}(imagePath(GetCurrentProcess()));
        return L"\\\\.\\pipe\\Riffroom.MCP."+std::to_wstring(session)+L"."+std::to_wstring(id);
    }();
    return path.c_str();
}
inline std::wstring wide(const std::string& str){
    int n=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,str.data(),int(str.size()),nullptr,0);
    std::wstring result(n,0);
    if(n)MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,str.data(),int(str.size()),result.data(),n);
    return result;
}
inline std::string utf8(const std::wstring& str){
    int n=WideCharToMultiByte(CP_UTF8,0,str.data(),int(str.size()),nullptr,0,nullptr,nullptr);
    std::string result(n,0);
    if(n)WideCharToMultiByte(CP_UTF8,0,str.data(),int(str.size()),result.data(),n,nullptr,nullptr);
    return result;
}
struct Pipe {
    HANDLE value=INVALID_HANDLE_VALUE;
    void close(){
        if(value!=INVALID_HANDLE_VALUE)CloseHandle(value);
        value=INVALID_HANDLE_VALUE;
    }
    ~Pipe(){close();}
};
}
