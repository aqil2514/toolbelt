use image::{RgbImage, imageops};
use imageops::FilterType::Triangle;

/// Ukuran gambar yang diberikan ke MODNet.
pub fn input_size(width: u32, height: u32) -> (u32, u32) {
    let skala = 512.0 / width.min(height) as f32;
    let bulatkan = |sisi:u32| {
        let hasil = sisi as f32 * skala;
        (hasil / 32.0).round() as u32 * 32
    };
    
    (bulatkan(width), bulatkan(height))
}

/// Mengubah gambar menjadi tensor [1, 3, h, w] dalam bentuk Vec datar.

pub fn to_tensor(image: &RgbImage, w: u32, h: u32) -> Vec<f32> {
    let small = imageops::resize(image, w, h, Triangle);
    let mut tensor = vec![];

    for color in 0..3{
        for point in small.pixels(){
            let v = point[color] as f32;
            tensor.push((v - 127.5) / 127.5);
        }
    }
  
  tensor
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgb;

    #[test]
    fn shortest_side_becomes_512() {
        assert_eq!(input_size(1024, 2048), (512, 1024));
        assert_eq!(input_size(300, 300), (512, 512));
    }

    #[test]
    fn size_is_multiple_of_32() {
        let (w, h) = input_size(1000, 667);
        assert_eq!((w % 32, h % 32), (0, 0));
    }

    #[test]
    fn tensor_is_planar_and_normalized() {
        let image = RgbImage::from_pixel(2, 2, Rgb([255, 0, 255]));
        let tensor = to_tensor(&image, 2, 2);
        assert_eq!(tensor[..4], [1.0; 4]); // R
        assert_eq!(tensor[4..8], [-1.0; 4]); // G
        assert_eq!(tensor[8..], [1.0; 4]); // B
    }
}
