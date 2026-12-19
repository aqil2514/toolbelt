mod composite;
mod infer;
mod preprocess;

use image::{DynamicImage, GrayImage, ImageDecoder, ImageReader, RgbImage, imageops};
use std::path::Path;
use tauri::{AppHandle, Manager, path::BaseDirectory};

/// `color`: warna latar baru [R, G, B]. `None` = transparan.
/// `output` sebaiknya .png, karena JPEG tidak bisa transparan.
#[tauri::command]
pub async fn remove_background(
    app: AppHandle,
    input: String,
    output: String,
    color: Option<[u8; 3]>,
) -> Result<String, String> {
    let model = app
        .path()
        .resolve("models/modnet.onnx", BaseDirectory::Resource)
        .map_err(|e| e.to_string())?;

    tauri::async_runtime::spawn_blocking(move || run(&model, &input, output, color))
        .await
        .map_err(|e| e.to_string())?
}

/// Alur: buka -> preprocess -> infer -> composite -> simpan.
fn run(
    model: &Path,
    input: &str,
    output: String,
    color: Option<[u8; 3]>,
) -> Result<String, String> {
    let original = open(input).map_err(|e| format!("Gagal membuka gambar: {e}"))?;
    let (width, height) = original.dimensions();

    let (w, h) = preprocess::input_size(width, height);
    let tensor = preprocess::to_tensor(&original, w, h);
    let matte = infer::infer(model, tensor, w, h)?;

    // Matte dari model (0.0 - 1.0) dikembalikan ke ukuran gambar asli.
    let matte = matte.iter().map(|v| (v * 255.0).round() as u8).collect();
    let matte = GrayImage::from_raw(w, h, matte).ok_or("Ukuran matte tidak sesuai")?;
    let matte = imageops::resize(&matte, width, height, imageops::FilterType::Triangle);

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
