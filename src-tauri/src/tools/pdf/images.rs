//! Gambar menjadi PDF, satu gambar per halaman.

use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::metadata::Orientation;
use image::{
    DynamicImage, ExtendedColorType, ImageDecoder, ImageFormat, ImageReader, Rgb, RgbImage,
};
use lopdf::{Document, Object, Stream, dictionary};
use serde::Deserialize;
use std::path::Path;

const A4: (f32, f32) = (595.28, 841.89);
const LETTER: (f32, f32) = (612.0, 792.0);
/// Resolusi untuk "Hemat ukuran" dan untuk halaman "Sesuai gambar".
const DPI: f32 = 150.0;
/// Batas sisi halaman menurut spesifikasi PDF.
const MAX_SIDE: f32 = 14_400.0;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Paper {
    A4,
    Letter,
    /// Halaman mengikuti ukuran gambar.
    Fit,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    Auto,
    Portrait,
    Landscape,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Margin {
    None,
    Small,
    Medium,
}

#[derive(Clone, Copy, Deserialize)]
pub struct Options {
    paper: Paper,
    orientation: Direction,
    margin: Margin,
    compact: bool,
}

#[derive(Debug, PartialEq)]
struct Layout {
    page: (f32, f32),
    /// Kiri, bawah, lebar, tinggi gambar di halaman, dalam poin.
    image: (f32, f32, f32, f32),
}

fn layout(width: u32, height: u32, options: Options) -> Layout {
    let margin = match options.margin {
        Margin::None => 0.0,
        Margin::Small => 28.35,  // 1 cm
        Margin::Medium => 56.69, // 2 cm
    };
    let (width, height) = (width as f32, height as f32);

    let page = match options.paper {
        // Arah tidak berlaku: halaman sudah sebentuk dengan gambarnya.
        Paper::Fit => {
            let limit = MAX_SIDE - 2.0 * margin;
            let scale = (72.0 / DPI).min(limit / width).min(limit / height);
            let image = (width * scale, height * scale);
            return Layout {
                page: (image.0 + 2.0 * margin, image.1 + 2.0 * margin),
                image: (margin, margin, image.0, image.1),
            };
        }
        Paper::A4 => A4,
        Paper::Letter => LETTER,
    };
    let landscape = match options.orientation {
        Direction::Auto => width > height,
        Direction::Portrait => false,
        Direction::Landscape => true,
    };
    let page = if landscape { (page.1, page.0) } else { page };

    let scale = ((page.0 - 2.0 * margin) / width).min((page.1 - 2.0 * margin) / height);
    let image = (width * scale, height * scale);
    Layout {
        page,
        image: (
            (page.0 - image.0) / 2.0,
            (page.1 - image.1) / 2.0,
            image.0,
            image.1,
        ),
    }
}

struct Encoded {
    data: Vec<u8>,
    width: u32,
    height: u32,
    gray: bool,
    jpeg: bool,
}

/// Membaca satu gambar dan menyiapkannya untuk ditanam di PDF.
fn prepare(path: &Path, options: Options) -> Result<(Encoded, Layout), String> {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let fail = |e: &dyn std::fmt::Display| format!("Gagal membaca {name}: {e}");

    let reader = ImageReader::open(path)
        .and_then(|r| r.with_guessed_format())
        .map_err(|e| fail(&e))?;
    let source_jpeg = reader.format() == Some(ImageFormat::Jpeg);
    let mut decoder = reader.into_decoder().map_err(|e| fail(&e))?;
    // Foto ponsel sering disimpan miring, dengan arahnya dicatat di EXIF.
    let orientation = decoder.orientation().unwrap_or(Orientation::NoTransforms);
    let color = decoder.original_color_type();
    let mut image = DynamicImage::from_decoder(decoder).map_err(|e| fail(&e))?;
    image.apply_orientation(orientation);

    let placed = layout(image.width(), image.height(), options);
    let mut resized = false;
    if options.compact {
        let target = (placed.image.2 / 72.0 * DPI).round().max(1.0) as u32;
        if image.width() > target {
            image = image.resize(target, u32::MAX, FilterType::Lanczos3);
            resized = true;
        }
    }

    let untouched = !resized && orientation == Orientation::NoTransforms;
    let plain_color = matches!(color, ExtendedColorType::L8 | ExtendedColorType::Rgb8);
    let encoded = if source_jpeg && untouched && plain_color {
        // JPEG ditanam apa adanya: tidak turun kualitas dan berkasnya kecil.
        Encoded {
            data: std::fs::read(path).map_err(|e| fail(&e))?,
            width: image.width(),
            height: image.height(),
            gray: color == ExtendedColorType::L8,
            jpeg: true,
        }
    } else {
        let rgb = on_white(image);
        let (width, height) = rgb.dimensions();
        let jpeg = source_jpeg || options.compact;
        let data = if jpeg {
            let quality = if options.compact { 82 } else { 92 };
            let mut data = Vec::new();
            JpegEncoder::new_with_quality(&mut data, quality)
                .encode_image(&rgb)
                .map_err(|e| fail(&e))?;
            data
        } else {
            rgb.into_raw()
        };
        Encoded {
            data,
            width,
            height,
            gray: false,
            jpeg,
        }
    };
    Ok((encoded, placed))
}

/// Bagian transparan dijadikan putih, seperti warna kertas.
fn on_white(image: DynamicImage) -> RgbImage {
    if !image.color().has_alpha() {
        return image.into_rgb8();
    }
    let rgba = image.into_rgba8();
    RgbImage::from_fn(rgba.width(), rgba.height(), |x, y| {
        let [r, g, b, a] = rgba.get_pixel(x, y).0;
        let mix = |c: u8| ((c as u32 * a as u32 + 255 * (255 - a as u32)) / 255) as u8;
        Rgb([mix(r), mix(g), mix(b)])
    })
}

pub fn build(paths: &[String], options: Options) -> Result<Document, String> {
    let mut document = Document::with_version("1.5");
    let pages_id = document.new_object_id();
    let mut kids: Vec<Object> = Vec::new();

    for path in paths {
        let (image, placed) = prepare(Path::new(path), options)?;

        let mut dictionary = dictionary! {
            "Type" => "XObject",
            "Subtype" => "Image",
            "Width" => image.width as i64,
            "Height" => image.height as i64,
            "ColorSpace" => if image.gray { "DeviceGray" } else { "DeviceRGB" },
            "BitsPerComponent" => 8,
        };
        if image.jpeg {
            dictionary.set("Filter", "DCTDecode");
        }
        let mut stream = Stream::new(dictionary, image.data);
        if !image.jpeg {
            stream.compress().map_err(|e| e.to_string())?;
        }
        let image_id = document.add_object(stream);

        let (x, y, width, height) = placed.image;
        let content = format!("q {width:.2} 0 0 {height:.2} {x:.2} {y:.2} cm /Im0 Do Q");
        let content_id = document.add_object(Stream::new(dictionary! {}, content.into_bytes()));

        let page = document.add_object(dictionary! {
            "Type" => "Page",
            "Parent" => pages_id,
            "MediaBox" => vec![
                0.into(), 0.into(), placed.page.0.into(), placed.page.1.into(),
            ],
            "Resources" => dictionary! { "XObject" => dictionary! { "Im0" => image_id } },
            "Contents" => content_id,
        });
        kids.push(page.into());
    }

    if kids.is_empty() {
        return Err("Belum ada gambar.".into());
    }
    document.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Count" => kids.len() as i64,
            "Kids" => kids,
        }),
    );
    let catalog = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
    document.trailer.set("Root", catalog);
    Ok(document)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};

    fn options(paper: Paper, orientation: Direction, margin: Margin, compact: bool) -> Options {
        Options {
            paper,
            orientation,
            margin,
            compact,
        }
    }

    #[test]
    fn turns_the_page_to_follow_the_image() {
        let auto = options(Paper::A4, Direction::Auto, Margin::None, false);
        assert_eq!(layout(400, 300, auto).page, (A4.1, A4.0));
        assert_eq!(layout(300, 400, auto).page, A4);

        let upright = options(Paper::A4, Direction::Portrait, Margin::Small, false);
        let (x, y, width, height) = layout(400, 300, upright).image;
        assert!((x - 28.35).abs() < 0.01);
        assert!((width / height - 4.0 / 3.0).abs() < 0.001);
        assert!((y * 2.0 + height - A4.1).abs() < 0.01);
    }

    #[test]
    fn fits_the_page_to_the_image() {
        let fit = options(Paper::Fit, Direction::Auto, Margin::None, false);
        assert_eq!(layout(1500, 750, fit).page, (720.0, 360.0));
        assert!(layout(100_000, 10, fit).page.0 <= MAX_SIDE);
    }

    #[test]
    fn builds_one_page_per_image() {
        let folder = std::env::temp_dir().join(format!("toolbelt-pdf-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let png = folder.join("a.png");
        let jpg = folder.join("b.jpg");
        RgbaImage::from_pixel(2000, 1000, Rgba([200, 0, 0, 120]))
            .save(&png)
            .unwrap();
        RgbImage::from_pixel(30, 40, Rgb([0, 90, 0]))
            .save(&jpg)
            .unwrap();
        let paths = [png.display().to_string(), jpg.display().to_string()];

        let mut document = build(
            &paths,
            options(Paper::A4, Direction::Auto, Margin::Small, true),
        )
        .unwrap();
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        assert_eq!(Document::load_mem(&bytes).unwrap().get_pages().len(), 2);

        // JPEG yang tidak diubah ditanam byte demi byte.
        let original = std::fs::read(&jpg).unwrap();
        assert!(bytes.windows(original.len()).any(|w| w == original));

        std::fs::remove_dir_all(folder).unwrap();
    }
}
