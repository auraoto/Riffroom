param(
    [string] $OutputDirectory = 'Riffroom-win-x64',
    [string] $WebView2Sdk = "$env:USERPROFILE\.nuget\packages\microsoft.web.webview2\1.0.1901.177"
)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    $sdk = Join-Path (Resolve-Path -LiteralPath $WebView2Sdk).Path 'build\native'
    $loader = Join-Path $sdk 'x64\WebView2Loader.dll'
    $out = $OutputDirectory
    New-Item -ItemType Directory -Path $out -Force | Out-Null
    node tools/build.mjs
    if ($LASTEXITCODE) { throw 'HTML build failed' }
    $resource = Join-Path $env:TEMP ("riffroom-" + [guid]::NewGuid().ToString() + ".o")
    $rc = "$resource.rc"
    try {
        $path = $loader.Replace('\','/')
        Set-Content -LiteralPath $rc -Encoding utf8NoBOM -Value ('#include "native/studio.rc"', ('102 RCDATA "' + $path + '"'))
        windres -I . -i $rc -O coff -o $resource
    } finally { Remove-Item -LiteralPath $rc -ErrorAction SilentlyContinue }
    if ($LASTEXITCODE) { throw 'Resource compilation failed' }
    clang++ -std=c++20 -Wall -Wextra -O2 -s -static -mwindows -municode -DUNICODE -D_UNICODE -fms-extensions -isystem "$sdk\include" native/main.cpp native/mcp.cpp $resource -lole32 -lshlwapi -lshell32 -ldwmapi -luuid -o "$out\Riffroom.exe"
    if ($LASTEXITCODE) { throw 'C++ build failed' }
    Remove-Item -LiteralPath $resource
    Copy-Item -LiteralPath "$WebView2Sdk\LICENSE.txt" -Destination "$out\WebView2-LICENSE.txt"
    Copy-Item -LiteralPath "$WebView2Sdk\NOTICE.txt" -Destination "$out\WebView2-NOTICE.txt"
    Copy-Item -LiteralPath 'native\JSON-LICENSE.txt','LICENSE','README.md','README.ru.md','assets\Manrope-OFL.txt','assets\Samples-license.txt' -Destination $out
    $pictures = Join-Path $out 'screenshots'
    New-Item -ItemType Directory -Path $pictures -Force | Out-Null
    Copy-Item -Path 'screenshots/*.png' -Destination $pictures
    $files = 'screenshots','Riffroom.exe','JSON-LICENSE.txt','WebView2-LICENSE.txt','WebView2-NOTICE.txt','LICENSE','README.md','README.ru.md','Manrope-OFL.txt','Samples-license.txt'
    Compress-Archive -LiteralPath ($files | ForEach-Object {Join-Path $out $_}) -DestinationPath "$out.zip" -Force
    Get-Item -LiteralPath "$out\Riffroom.exe","$out.zip" | Select-Object Name,Length
} finally {
    Pop-Location
}
