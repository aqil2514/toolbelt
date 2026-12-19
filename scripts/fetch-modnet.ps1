# Mengunduh model MODNet (hapus latar) ke src-tauri/models.
$ErrorActionPreference = "Stop"

# Dikunci ke satu revisi supaya isi file tidak berubah.
$url = "https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model.onnx"
$hash = "07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9"

$models = Join-Path $PSScriptRoot "..\src-tauri\models"
$file = Join-Path $models "modnet.onnx"
New-Item -ItemType Directory -Force $models | Out-Null

Write-Host "Mengunduh MODNet..."
Invoke-WebRequest $url -OutFile $file
if ((Get-FileHash $file -Algorithm SHA256).Hash -ne $hash) {
    Remove-Item $file
    throw "Hash file unduhan tidak cocok."
}
Write-Host "Selesai."
