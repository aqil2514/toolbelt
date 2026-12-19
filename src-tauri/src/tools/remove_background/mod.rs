mod composite;
mod infer;
mod matte;
mod preprocess;
mod solid;

use super::output;
use image::{DynamicImage, ImageDecoder, ImageReader, RgbImage};
use matte::Mode;
use std::path::Path;
use tauri::{AppHandle, Manager, path::BaseDirectory};

/// `color`: warna latar baru [R, G, B]. `None` = transparan.
/// `mode`: cara memisahkan objek dari latar.
/// `tolerance`: hanya untuk mode latar polos.
/// Hasilnya PNG sementara; path-nya dikembalikan untuk pratinjau.
#[tauri::command]
pub async fn remove_background(
    app: AppHandle,
    input: String,
    color: Option<[u8; 3]>,
    mode: Mode,
    tolerance: u8,
) -> Result<String, String> {
    let output = output::temp_output(&app, &input)?.display().to_string();
    let models = app
        .path()
        .resolve("models", BaseDirectory::Resource)
        .map_err(|e| e.to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        run(&models, &input, output, color, mode, tolerance)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Alur: buka -> buat matte -> composite -> simpan.
fn run(
    models: &Path,
    input: &str,
    output: String,
    color: Option<[u8; 3]>,
    mode: Mode,
    tolerance: u8,
) -> Result<String, String> {
    let original = open(input).map_err(|e| format!("Gagal membuka gambar: {e}"))?;
    let matte = matte::create(models, &original, mode, tolerance)?;

    let mut result = DynamicImage::ImageRgba8(composite::composite(&original, &matte, color));
    // JPEG tidak mendukung alpha; dengan latar berwarna alpha memang tidak perlu.
    if color.is_some() {
        result = result.into_rgb8().into();
    }
    result
        .save(&output)
        .map_err(|e| format!("Gagal menyimpan gambar: {e}"))?;
    Ok(output)
}

/// Membuka gambar sekaligus menerapkan rotasi EXIF (foto dari HP).
fn open(path: &str) -> image::ImageResult<RgbImage> {
    let mut decoder = ImageReader::open(path)?
        .with_guessed_format()?
        .into_decoder()?;
    let orientation = decoder.orientation()?;
    let mut image = DynamicImage::from_decoder(decoder)?;
    image.apply_orientation(orientation);
    Ok(image.into_rgb8())
}
