//! Alat PDF: gabung, pisah, dan gambar menjadi PDF. Berkas asal tidak pernah
//! diubah, dan berkas yang sudah ada tidak pernah ditimpa.

mod assemble;
mod images;

use lopdf::{Document, Object};
use serde::{Deserialize, Serialize};
use std::fs::OpenOptions;
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

use super::queue::store;

#[derive(Serialize)]
pub struct Info {
    pages: usize,
    /// Ukuran kertas halaman pertama, mis. "A4".
    paper: String,
    bytes: u64,
}

#[derive(Serialize)]
pub struct Saved {
    files: Vec<String>,
    /// Jumlah halaman di semua berkas hasil.
    pages: usize,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Split {
    /// Halaman terpilih disatukan jadi satu berkas.
    Pick,
    /// Tiap halaman terpilih jadi satu berkas.
    Each,
    /// Tiap sekian halaman terpilih jadi satu berkas.
    Every,
}

/// Berkas di `paths` yang bisa dipakai; folder dibuka satu tingkat.
#[tauri::command]
pub fn pdf_expand(paths: Vec<String>, images: bool) -> Vec<String> {
    let extensions: &[&str] = if images {
        &["jpg", "jpeg", "png", "webp"]
    } else {
        &["pdf"]
    };
    store::expand(&paths, extensions)
}

/// Keterangan satu PDF. Sekaligus mengizinkan tampilan membacanya untuk
/// pratinjau halaman.
#[tauri::command]
pub async fn pdf_info(app: AppHandle, path: String) -> Result<Info, String> {
    if pdf_expand(vec![path.clone()], false) != [path.clone()] {
        return Err("Berkas ini bukan PDF.".into());
    }
    app.asset_protocol_scope()
        .allow_file(&path)
        .map_err(|e| e.to_string())?;

    blocking(move || {
        let path = Path::new(&path);
        let document = assemble::load(path)?;
        let pages = document.get_pages();
        let paper = pages
            .values()
            .next()
            .map(|&id| paper_name(&document, id))
            .unwrap_or_default();
        let bytes = std::fs::metadata(path).map_err(|e| e.to_string())?.len();
        Ok(Info {
            pages: pages.len(),
            paper,
            bytes,
        })
    })
    .await
}

#[tauri::command]
pub async fn pdf_merge(
    files: Vec<String>,
    folder: String,
    name: String,
    bookmarks: bool,
    skip_blank: bool,
) -> Result<Saved, String> {
    blocking(move || {
        let parts = files
            .iter()
            .map(|file| {
                let path = Path::new(file);
                Ok(assemble::Part {
                    document: assemble::load(path)?,
                    pages: Vec::new(),
                    title: bookmarks.then(|| stem_of(path)),
                })
            })
            .collect::<Result<Vec<_>, String>>()?;
        let mut document = assemble::assemble(parts, skip_blank)?;
        let pages = document.get_pages().len();
        let path = save(&mut document, Path::new(&folder), &file_stem(&name)?)?;
        Ok(Saved {
            files: vec![path],
            pages,
        })
    })
    .await
}

#[tauri::command]
pub async fn pdf_split(
    file: String,
    pages: Vec<u32>,
    mode: Split,
    every: usize,
    folder: String,
    name: String,
) -> Result<Saved, String> {
    blocking(move || {
        let document = assemble::load(Path::new(&file))?;
        let stem = file_stem(&name)?;
        let groups = groups(&pages, mode, every)?;
        let total = groups.iter().map(Vec::len).sum();

        let mut files = Vec::new();
        for (i, group) in groups.into_iter().enumerate() {
            let stem = match mode {
                Split::Pick => stem.clone(),
                Split::Each => format!("{stem}-halaman-{}", group[0]),
                Split::Every => format!("{stem}-{}", i + 1),
            };
            let part = assemble::Part {
                document: document.clone(),
                pages: group,
                title: None,
            };
            let mut result = assemble::assemble(vec![part], false)?;
            files.push(save(&mut result, Path::new(&folder), &stem)?);
        }
        Ok(Saved {
            files,
            pages: total,
        })
    })
    .await
}

#[tauri::command]
pub async fn pdf_from_images(
    files: Vec<String>,
    folder: String,
    name: String,
    options: images::Options,
) -> Result<Saved, String> {
    blocking(move || {
        let mut document = images::build(&files, options)?;
        let path = save(&mut document, Path::new(&folder), &file_stem(&name)?)?;
        Ok(Saved {
            files: vec![path],
            pages: files.len(),
        })
    })
    .await
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())?
}

fn groups(pages: &[u32], mode: Split, every: usize) -> Result<Vec<Vec<u32>>, String> {
    let mut pages = pages.to_vec();
    pages.sort_unstable();
    pages.dedup();
    if pages.is_empty() {
        return Err("Pilih minimal satu halaman.".into());
    }
    Ok(match mode {
        Split::Pick => vec![pages],
        Split::Each => pages.into_iter().map(|p| vec![p]).collect(),
        Split::Every if every == 0 => return Err("Jumlah halaman minimal 1.".into()),
        Split::Every => pages.chunks(every).map(<[u32]>::to_vec).collect(),
    })
}

fn stem_of(path: &Path) -> String {
    path.file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// Nama dari pengguna, tanpa akhiran `.pdf` dan tanpa karakter yang dilarang.
fn file_stem(name: &str) -> Result<String, String> {
    let name = name.trim();
    let name = match name.len().checked_sub(4) {
        Some(at) if name.is_char_boundary(at) && name[at..].eq_ignore_ascii_case(".pdf") => {
            &name[..at]
        }
        _ => name,
    };
    let clean: String = name
        .chars()
        .filter(|c| !c.is_control() && !r#"<>:"/\|?*"#.contains(*c))
        .collect();
    // Windows menolak nama yang berakhiran titik atau spasi.
    let clean = clean.trim().trim_end_matches('.').to_string();
    if clean.is_empty() {
        return Err("Isi nama hasil dulu.".into());
    }
    Ok(clean)
}

/// Menyimpan sebagai `stem.pdf`, atau `stem (2).pdf` dan seterusnya bila sudah
/// ada.
fn save(document: &mut Document, folder: &Path, stem: &str) -> Result<String, String> {
    let fail = |e: std::io::Error| format!("Gagal menyimpan PDF: {e}");
    for number in 1..10_000 {
        let path: PathBuf = folder.join(match number {
            1 => format!("{stem}.pdf"),
            _ => format!("{stem} ({number}).pdf"),
        });
        let file = match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(file) => file,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(fail(e)),
        };
        let mut writer = BufWriter::new(file);
        let written = document.save_to(&mut writer).and_then(|_| writer.flush());
        if let Err(e) = written {
            drop(writer);
            let _ = std::fs::remove_file(&path);
            return Err(fail(e));
        }
        return Ok(path.display().to_string());
    }
    Err("Terlalu banyak berkas dengan nama itu.".into())
}

fn paper_name(document: &Document, page: lopdf::ObjectId) -> String {
    let mut current = document.get_dictionary(page).ok();
    let mut size = None;
    let mut rotate = 0;
    let mut rotate_found = false;
    for _ in 0..64 {
        let Some(node) = current else { break };
        if size.is_none() {
            size = node
                .get_deref(b"MediaBox", document)
                .and_then(Object::as_array)
                .ok()
                .and_then(|values| {
                    let v: Vec<f32> = values.iter().filter_map(|v| v.as_float().ok()).collect();
                    (v.len() == 4).then(|| ((v[2] - v[0]).abs(), (v[3] - v[1]).abs()))
                });
        }
        if !rotate_found && let Ok(value) = node.get(b"Rotate").and_then(Object::as_i64) {
            rotate = value;
            rotate_found = true;
        }
        current = node
            .get(b"Parent")
            .and_then(Object::as_reference)
            .and_then(|id| document.get_dictionary(id))
            .ok();
    }

    let Some((mut width, mut height)) = size else {
        return String::new();
    };
    if rotate.rem_euclid(180) == 90 {
        std::mem::swap(&mut width, &mut height);
    }
    let (short, long) = (width.min(height), width.max(height));
    let near = |a: f32, b: f32| (a - b).abs() < 3.0;
    let name = [
        ("A4", 595.0, 842.0),
        ("A3", 842.0, 1191.0),
        ("A5", 420.0, 595.0),
        ("Letter", 612.0, 792.0),
        ("Legal", 612.0, 1008.0),
        ("F4", 609.0, 936.0),
    ]
    .into_iter()
    .find(|&(_, w, h)| near(short, w) && near(long, h));
    match name {
        Some((name, ..)) => name.to_string(),
        None => format!(
            "{:.0} × {:.0} mm",
            width * 25.4 / 72.0,
            height * 25.4 / 72.0
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn groups_pages_by_mode() {
        let pages = [5, 1, 2, 2, 9];
        assert_eq!(groups(&pages, Split::Pick, 0).unwrap(), [vec![1, 2, 5, 9]]);
        assert_eq!(groups(&pages, Split::Each, 0).unwrap().len(), 4);
        assert_eq!(
            groups(&pages, Split::Every, 3).unwrap(),
            [vec![1, 2, 5], vec![9]]
        );
        assert!(groups(&pages, Split::Every, 0).is_err());
        assert!(groups(&[], Split::Pick, 0).is_err());
    }

    #[test]
    fn cleans_the_file_name() {
        assert_eq!(file_stem(" Laporan.PDF ").unwrap(), "Laporan");
        assert_eq!(file_stem("a/b\\c:d?.pdf").unwrap(), "abcd");
        assert!(file_stem(".pdf").is_err());
        assert!(file_stem("  ").is_err());
    }

    #[test]
    fn never_overwrites_an_existing_file() {
        let folder = std::env::temp_dir().join(format!("toolbelt-simpan-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        std::fs::create_dir_all(&folder).unwrap();

        let mut document = assemble::tests::sample(&["a"]);
        let first = save(&mut document, &folder, "hasil").unwrap();
        let second = save(&mut document, &folder, "hasil").unwrap();
        assert!(first.ends_with("hasil.pdf"));
        assert!(second.ends_with("hasil (2).pdf"));
        let id = *document.get_pages().values().next().unwrap();
        assert_eq!(paper_name(&document, id), "A4");

        std::fs::remove_dir_all(folder).unwrap();
    }
}
