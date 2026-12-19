use image::{GrayImage, RgbImage, RgbaImage};

/// Menggabungkan gambar asli dengan matte (255 = orang, 0 = latar).
pub fn composite(original: &RgbImage, matte: &GrayImage, color: Option<[u8; 3]>) -> RgbaImage {
    RgbaImage::from_fn(original.width(), original.height(), |x, y| {
        let pixel = original.get_pixel(x, y);
        let m = matte.get_pixel(x, y)[0];

        match color {
            // Titik latar penuh: warna aslinya ikut dibuang, tidak hanya disembunyikan.
            None if m == 0 => image::Rgba([0, 0, 0, 0]),
            None => image::Rgba([pixel[0], pixel[1], pixel[2], m]),
            Some(bg) => {
                // Campur sesuai takaran matte supaya tepinya halus.
                let m = m as u32;
                let mix = |i: usize| ((pixel[i] as u32 * m + bg[i] as u32 * (255 - m)) / 255) as u8;
                image::Rgba([mix(0), mix(1), mix(2), 255])
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Luma, Rgb, Rgba};

    fn sample() -> (RgbImage, GrayImage) {
        let original = RgbImage::from_pixel(2, 1, Rgb([10, 20, 30]));
        let mut matte = GrayImage::new(2, 1);
        matte.put_pixel(0, 0, Luma([255])); // orang; piksel (1, 0) = latar
        (original, matte)
    }

    #[test]
    fn transparent_background() {
        let (original, matte) = sample();
        let result = composite(&original, &matte, None);
        assert_eq!(*result.get_pixel(0, 0), Rgba([10, 20, 30, 255]));
        assert_eq!(result.get_pixel(1, 0)[3], 0);
    }

    #[test]
    fn solid_background() {
        let (original, matte) = sample();
        let result = composite(&original, &matte, Some([200, 0, 0]));
        assert_eq!(*result.get_pixel(0, 0), Rgba([10, 20, 30, 255]));
        assert_eq!(*result.get_pixel(1, 0), Rgba([200, 0, 0, 255]));
    }
}
