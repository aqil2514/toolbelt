use super::{infer, preprocess, solid};
use image::{GrayImage, RgbImage, imageops};
use serde::Deserialize;
use std::path::Path;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    /// Foto orang (MODNet).
    Portrait,
    /// Objek umum (ISNet).
    General,
    /// Karakter anime / ilustrasi (ISNet yang dilatih untuk anime).
    Anime,
    /// Latar satu atau beberapa warna polos, tanpa model.
    Solid,
}

/// Membuat matte seukuran gambar asli (255 = objek, 0 = latar).
pub fn create(
    models: &Path,
    image: &RgbImage,
    mode: Mode,
    tolerance: u8,
) -> Result<GrayImage, String> {
    let (width, height) = image.dimensions();

    let (values, w, h) = match mode {
        Mode::Solid => return Ok(solid::matte(image, tolerance)),
        Mode::Portrait => {
            let (w, h) = preprocess::input_size(width, height);
            let tensor = preprocess::to_tensor(image, w, h);
            let values = infer::infer(&models.join("modnet.onnx"), tensor, w, h)?;
            (values, w, h)
        }
        Mode::General => {
            let size = 1024;
            // ISNet meminta -0.5..0.5, setengah dari rentang MODNet.
            let mut tensor = preprocess::to_tensor(image, size, size);
            tensor.iter_mut().for_each(|v| *v *= 0.5);
            let values = infer::infer(&models.join("isnet-general-use.onnx"), tensor, size, size)?;
            (stretch(values), size, size)
        }
        Mode::Anime => {
            let size = 1024;
            let mut tensor = preprocess::to_tensor(image, size, size);
            subtract_mean(&mut tensor);
            let values = infer::infer(&models.join("isnet-anime.onnx"), tensor, size, size)?;
            (stretch(values), size, size)
        }
    };

    // Matte dari model (0.0 - 1.0) dikembalikan ke ukuran gambar asli.
    let pixels = values.iter().map(|v| (v * 255.0).round() as u8).collect();
    let matte = GrayImage::from_raw(w, h, pixels).ok_or("Ukuran matte tidak sesuai")?;
    Ok(imageops::resize(
        &matte,
        width,
        height,
        imageops::FilterType::Triangle,
    ))
}

/// ISNet anime meminta `x - rata-rata` per channel (x = 0..1), sedangkan
/// `to_tensor` menghasilkan -1..1 dalam urutan semua R, lalu G, lalu B.
fn subtract_mean(tensor: &mut [f32]) {
    const MEAN: [f32; 3] = [0.485, 0.456, 0.406];
    let plane = tensor.len() / 3;
    for (channel, mean) in tensor.chunks_mut(plane).zip(MEAN) {
        channel
            .iter_mut()
            .for_each(|v| *v = (*v + 1.0) / 2.0 - mean);
    }
}

/// Keluaran ISNet direntangkan supaya nilai terkecil 0.0 dan terbesar 1.0.
fn stretch(values: Vec<f32>) -> Vec<f32> {
    let min = values.iter().copied().fold(f32::INFINITY, f32::min);
    let max = values.iter().copied().fold(f32::NEG_INFINITY, f32::max);
    let range = (max - min).max(f32::EPSILON);
    values.into_iter().map(|v| (v - min) / range).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn subtracts_the_mean_of_each_channel() {
        // Satu piksel putih: R, G, B.
        let mut tensor = vec![1.0; 3];
        subtract_mean(&mut tensor);
        assert_eq!(tensor, [1.0 - 0.485, 1.0 - 0.456, 1.0 - 0.406]);
    }
}
