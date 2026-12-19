# Mengunduh whisper.cpp (versi CPU) ke src-tauri/binaries.
# Model tidak diunduh di sini; aplikasi mengunduhnya saat pertama dipakai.
$ErrorActionPreference = "Stop"

$url = "https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.2/whisper-bin-x64.zip"
$hash = "49dcc16de826f20bd53d44f947a1ae49dfa81f86cad67a64d80820cb192d674a"

$tauri = Join-Path $PSScriptRoot "..\src-tauri"
$temp = Join-Path ([IO.Path]::GetTempPath()) "whisper-$([guid]::NewGuid())"
$zip = Join-Path $temp "whisper.zip"
$unpacked = Join-Path $temp "isi"

New-Item -ItemType Directory -Force $unpacked, "$tauri\binaries\whisper" | Out-Null
try {
    Write-Host "Mengunduh whisper.cpp..."
    Invoke-WebRequest $url -OutFile $zip
    if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $hash) {
        throw "Hash file unduhan tidak cocok."
    }
    Expand-Archive $zip $unpacked
    $release = Join-Path $unpacked "Release"
    Copy-Item "$release\whisper-cli.exe" "$tauri\binaries\whisper-cli-x86_64-pc-windows-msvc.exe"
    # Satu DLL ggml-cpu per jenis prosesor; yang cocok dipilih saat jalan.
    foreach ($dll in "whisper.dll", "ggml.dll", "ggml-base.dll", "ggml-cpu-*.dll") {
        Copy-Item "$release\$dll" "$tauri\binaries\whisper\"
    }
    Write-Host "Selesai."
}
finally {
    Remove-Item -Recurse -Force $temp
}
