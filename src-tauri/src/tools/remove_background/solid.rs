use image::{GrayImage, Luma, Rgb, RgbImage};
use std::collections::HashMap;

/// Matte untuk latar polos, seperti "magic wand" dari tepi gambar.
///
/// 1. Warna yang sering muncul di tepi gambar dianggap warna latar.
/// 2. Dari tepi, titik yang mirip warna itu dan saling menyambung dibuang.
///
/// Warna latar yang terkurung di dalam objek (misalnya putih mata) tetap ada.
pub fn matte(image: &RgbImage, tolerance: u8) -> GrayImage {
    let (width, height) = image.dimensions();
    let backgrounds = background_colors(image);
    let mut matte = GrayImage::from_pixel(width, height, Luma([255]));
    let mut queue = Vec::new();

    // Titik tepi yang warnanya warna latar menjadi titik awal.
    for (x, y) in border(width, height) {
        let pixel = *image.get_pixel(x, y);
        let found = backgrounds
            .iter()
            .find(|bg| distance(pixel, **bg) <= tolerance);
        if let Some(bg) = found {
            if matte.get_pixel(x, y)[0] != 0 {
                matte.put_pixel(x, y, Luma([0]));
                queue.push((x, y, *bg));
            }
        }
    }

    // Menjalar ke tetangga selama warnanya masih mirip latar asalnya.
    while let Some((x, y, bg)) = queue.pop() {
        let neighbors = [
            (x.wrapping_sub(1), y),
            (x + 1, y),
            (x, y.wrapping_sub(1)),
            (x, y + 1),
        ];
        for (nx, ny) in neighbors {
            if nx < width
                && ny < height
                && matte.get_pixel(nx, ny)[0] != 0
                && distance(*image.get_pixel(nx, ny), bg) <= tolerance
            {
                matte.put_pixel(nx, ny, Luma([0]));
                queue.push((nx, ny, bg));
            }
        }
    }

    matte
}

/// Semua titik di keempat tepi gambar.
fn border(width: u32, height: u32) -> impl Iterator<Item = (u32, u32)> {
    let horizontal = (0..width).flat_map(move |x| [(x, 0), (x, height - 1)]);
    let vertical = (0..height).flat_map(move |y| [(0, y), (width - 1, y)]);
    horizontal.chain(vertical)
}

/// Warna yang mengisi minimal 5% tepi gambar. Objek yang hanya sedikit
/// menyentuh tepi tidak ikut dianggap latar.
fn background_colors(image: &RgbImage) -> Vec<Rgb<u8>> {
    let (width, height) = image.dimensions();
    let mut groups: HashMap<[u8; 3], (u32, [u32; 3])> = HashMap::new();
    let mut total = 0;

    for (x, y) in border(width, height) {
        let pixel = image.get_pixel(x, y).0;
        // Warna yang hampir sama dikelompokkan.
        let group = groups.entry(pixel.map(|v| v / 16)).or_default();
        group.0 += 1;
        for i in 0..3 {
            group.1[i] += pixel[i] as u32;
        }
        total += 1;
    }

    groups
        .values()
        .filter(|(count, _)| count * 20 >= total)
        .map(|(count, sum)| Rgb(sum.map(|v| (v / count) as u8)))
        .collect()
}

/// Selisih terbesar di antara channel R, G, B.
fn distance(a: Rgb<u8>, b: Rgb<u8>) -> u8 {
    (0..3).map(|i| a[i].abs_diff(b[i])).max().unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    const WHITE: Rgb<u8> = Rgb([255, 255, 255]);
    const RED: Rgb<u8> = Rgb([200, 0, 0]);

    // Kotak merah dengan satu titik putih di tengahnya, di atas latar putih.
    fn ring() -> RgbImage {
        RgbImage::from_fn(9, 9, |x, y| {
            let inside = (2..7).contains(&x) && (2..7).contains(&y);
            if inside && (x, y) != (4, 4) {
                RED
            } else {
                WHITE
            }
        })
    }

    #[test]
    fn removes_only_connected_background() {
        let matte = matte(&ring(), 10);
        assert_eq!(matte.get_pixel(0, 0)[0], 0);
        assert_eq!(matte.get_pixel(2, 2)[0], 255);
        assert_eq!(matte.get_pixel(4, 4)[0], 255); // putih terkurung
    }

    #[test]
    fn handles_two_background_colors() {
        let image = RgbImage::from_fn(
            10,
            10,
            |_, y| {
                if y < 5 { Rgb([229, 229, 229]) } else { WHITE }
            },
        );
        assert!(matte(&image, 10).pixels().all(|p| p[0] == 0));
    }
}
