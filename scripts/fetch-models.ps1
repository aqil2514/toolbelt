# Mengunduh model hapus latar (MODNet dan ISNet) ke src-tauri/models.
$ErrorActionPreference = "Stop"

$models = @(
    @{
        Name = "modnet.onnx"
        # Dikunci ke satu revisi supaya isi file tidak berubah.
        Url  = "https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model.onnx"
        Hash = "07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9"
    },
    @{
        Name = "isnet-general-use.onnx"
        Url  = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx"
        Hash = "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a"
    }
)

$folder = Join-Path $PSScriptRoot "..\src-tauri\models"
New-Item -ItemType Directory -Force $folder | Out-Null

foreach ($model in $models) {
    $file = Join-Path $folder $model.Name
    if ((Test-Path $file) -and (Get-FileHash $file -Algorithm SHA256).Hash -eq $model.Hash) {
        Write-Host "$($model.Name) sudah ada."
        continue
    }
    Write-Host "Mengunduh $($model.Name)..."
    Invoke-WebRequest $model.Url -OutFile $file
    if ((Get-FileHash $file -Algorithm SHA256).Hash -ne $model.Hash) {
        Remove-Item $file
        throw "Hash file unduhan tidak cocok: $($model.Name)"
    }
}
Write-Host "Selesai."
