# Mengunduh Real-ESRGAN ke src-tauri/binaries dan src-tauri/models.
# Jalankan sekali setelah clone: npm run setup
$ErrorActionPreference = "Stop"

$url = "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-windows.zip"
$hash = "abc02804e17982a3be33675e4d471e91ea374e65b70167abc09e31acb412802d"

$tauri = Join-Path $PSScriptRoot "..\src-tauri"
$temp = Join-Path ([IO.Path]::GetTempPath()) "realesrgan-$([guid]::NewGuid())"
$zip = Join-Path $temp "realesrgan.zip"
$unpacked = Join-Path $temp "isi"

New-Item -ItemType Directory -Force $unpacked, "$tauri\binaries", "$tauri\models" | Out-Null
try {
    Write-Host "Mengunduh Real-ESRGAN..."
    Invoke-WebRequest $url -OutFile $zip
    if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $hash) {
        throw "Hash file unduhan tidak cocok."
    }
    Expand-Archive $zip $unpacked
    Copy-Item "$unpacked\realesrgan-ncnn-vulkan.exe" "$tauri\binaries\realesrgan-ncnn-vulkan-x86_64-pc-windows-msvc.exe"
    Copy-Item "$unpacked\vcomp140.dll" "$tauri\binaries\"
    Copy-Item "$unpacked\models\*" "$tauri\models\"
    Write-Host "Selesai."
}
finally {
    Remove-Item -Recurse -Force $temp
}
