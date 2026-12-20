//! Data antrean dan penyimpanannya sebagai JSON. Murni, tanpa Tauri.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub const VERSION: u32 = 1;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Hash, Debug)]
#[serde(rename_all = "kebab-case")]
pub enum Tool {
    Upscaler,
    HapusLatar,
    Transkrip,
}

impl Tool {
    pub fn file_name(self) -> &'static str {
        match self {
            Tool::Upscaler => "upscaler.json",
            Tool::HapusLatar => "hapus-latar.json",
            Tool::Transkrip => "transkrip.json",
        }
    }

    /// Ekstensi berkas yang boleh masuk antrean alat ini.
    pub fn extensions(self) -> &'static [&'static str] {
        match self {
            Tool::Upscaler | Tool::HapusLatar => &["jpg", "jpeg", "png", "webp"],
            Tool::Transkrip => &[
                "mp3", "wav", "m4a", "mp4", "ogg", "opus", "flac", "aac", "webm",
            ],
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Menunggu,
    Diproses,
    Selesai,
    Gagal,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Item {
    pub id: String,
    /// Berkas asli yang dipilih pengguna.
    pub sumber: String,
    /// Transkrip: WAV 16 kHz hasil konversi di tampilan, disimpan di folder data.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audio: Option<String>,
    pub status: Status,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hasil: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pesan: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Queue {
    pub versi: u32,
    pub alat: Tool,
    pub dibuat: String,
    /// Bentuknya tergantung alat; diperiksa saat antrean dimulai.
    pub pengaturan: Value,
    pub folder_tujuan: String,
    pub akhiran: String,
    pub berkas: Vec<Item>,
}

impl Queue {
    pub fn new(alat: Tool) -> Self {
        Queue {
            versi: VERSION,
            alat,
            dibuat: now_iso(),
            pengaturan: Value::Null,
            folder_tujuan: String::new(),
            akhiran: String::new(),
            berkas: Vec::new(),
        }
    }

    /// Dari file JSON. Berkas yang tadinya sedang diproses (aplikasi ditutup
    /// di tengah jalan) dikembalikan ke menunggu. File rusak atau versi lain
    /// dianggap tidak ada.
    pub fn load(path: &Path, alat: Tool) -> Self {
        let parsed = std::fs::read(path)
            .ok()
            .and_then(|bytes| serde_json::from_slice::<Queue>(&bytes).ok())
            .filter(|q| q.versi == VERSION && q.alat == alat);
        let Some(mut queue) = parsed else {
            return Queue::new(alat);
        };
        for item in &mut queue.berkas {
            if item.status == Status::Diproses {
                item.status = Status::Menunggu;
            }
        }
        queue
    }

    /// Ditulis ke file sementara dulu supaya file lama tidak rusak bila gagal.
    pub fn save(&self, path: &Path) -> Result<(), String> {
        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder).map_err(|e| e.to_string())?;
        }
        let json = serde_json::to_vec_pretty(self).map_err(|e| e.to_string())?;
        let temp = path.with_extension("json.tmp");
        std::fs::write(&temp, json).map_err(|e| e.to_string())?;
        std::fs::rename(&temp, path).map_err(|e| e.to_string())
    }

    pub fn item_mut(&mut self, id: &str) -> Option<&mut Item> {
        self.berkas.iter_mut().find(|i| i.id == id)
    }

    pub fn next_waiting(&self) -> Option<&Item> {
        self.berkas.iter().find(|i| i.status == Status::Menunggu)
    }

    /// Menambah berkas yang belum ada di antrean (atau sudah selesai). Id-nya
    /// dikembalikan; None bila berkas itu masih menunggu atau diproses.
    pub fn add(&mut self, sumber: String, audio: Option<String>) -> Option<String> {
        let duplicate = self
            .berkas
            .iter()
            .any(|i| i.sumber == sumber && matches!(i.status, Status::Menunggu | Status::Diproses));
        if duplicate {
            return None;
        }
        let id = new_id();
        self.berkas.push(Item {
            id: id.clone(),
            sumber,
            audio,
            status: Status::Menunggu,
            hasil: None,
            pesan: None,
        });
        Some(id)
    }
}

/// Id pendek yang unik selama aplikasi berjalan.
pub fn new_id() -> String {
    use std::sync::atomic::{AtomicU64, Ordering};
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or_default();
    format!("{millis:x}{:x}", COUNTER.fetch_add(1, Ordering::Relaxed))
}

/// Waktu sekarang dalam UTC, misalnya "2026-12-20T05:45:00Z".
pub fn now_iso() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or_default();
    iso_from_unix(secs)
}

fn iso_from_unix(secs: u64) -> String {
    let days = (secs / 86_400) as i64;
    let rest = secs % 86_400;
    // Algoritma "civil from days" (Howard Hinnant).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        rest / 3600,
        rest % 3600 / 60,
        rest % 60
    )
}

/// Nama dasar hasil di `folder` (tanpa ekstensi): nama asli + akhiran, diberi
/// nomor bila salah satu `extensions` sudah ada, supaya tidak menimpa berkas.
pub fn output_base(folder: &Path, source: &str, suffix: &str, extensions: &[&str]) -> PathBuf {
    let stem = Path::new(source)
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "hasil".into());
    let taken = |name: &str| {
        extensions
            .iter()
            .any(|ext| folder.join(format!("{name}.{ext}")).exists())
    };
    let mut name = format!("{stem}{suffix}");
    let mut number = 2;
    while taken(&name) {
        name = format!("{stem}{suffix} ({number})");
        number += 1;
    }
    folder.join(name)
}

/// `base` + "." + `extension`, tanpa memotong titik di nama berkas.
pub fn with_ext(base: &Path, extension: &str) -> PathBuf {
    let mut path = base.as_os_str().to_owned();
    path.push(".");
    path.push(extension);
    PathBuf::from(path)
}

/// Berkas di `paths` yang cocok dengan `extensions`. Folder dibuka satu
/// tingkat (tidak masuk ke subfolder) dan isinya diurutkan menurut nama.
pub fn expand(paths: &[String], extensions: &[&str]) -> Vec<String> {
    let matches = |path: &Path| {
        path.extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| extensions.contains(&e.to_ascii_lowercase().as_str()))
    };
    let mut result = Vec::new();
    for path in paths {
        let path = Path::new(path);
        if path.is_dir() {
            let Ok(entries) = std::fs::read_dir(path) else {
                continue;
            };
            let mut files: Vec<PathBuf> = entries
                .filter_map(|e| e.ok().map(|e| e.path()))
                .filter(|p| p.is_file() && matches(p))
                .collect();
            files.sort();
            result.extend(files.into_iter().map(|p| p.display().to_string()));
        } else if path.is_file() && matches(path) {
            result.push(path.display().to_string());
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_folder(name: &str) -> PathBuf {
        let folder =
            std::env::temp_dir().join(format!("toolbelt-antrean-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        std::fs::create_dir_all(&folder).unwrap();
        folder
    }

    #[test]
    fn formats_utc_time() {
        assert_eq!(iso_from_unix(0), "1970-01-01T00:00:00Z");
        assert_eq!(iso_from_unix(1_798_349_100), "2026-12-27T05:25:00Z");
        assert_eq!(iso_from_unix(951_782_400), "2000-02-29T00:00:00Z");
    }

    #[test]
    fn saves_and_resumes() {
        let folder = temp_folder("simpan");
        let path = folder.join("upscaler.json");
        let mut queue = Queue::new(Tool::Upscaler);
        queue.akhiran = "_4x".into();
        let a = queue.add("D:\\Foto\\a.jpg".into(), None).unwrap();
        let b = queue.add("D:\\Foto\\b.jpg".into(), None).unwrap();
        assert!(queue.add("D:\\Foto\\a.jpg".into(), None).is_none());
        queue.item_mut(&a).unwrap().status = Status::Selesai;
        queue.item_mut(&b).unwrap().status = Status::Diproses;
        queue.save(&path).unwrap();

        let json = std::fs::read_to_string(&path).unwrap();
        assert!(json.contains("\"folderTujuan\""));
        assert!(json.contains("\"alat\": \"upscaler\""));

        let loaded = Queue::load(&path, Tool::Upscaler);
        assert_eq!(loaded.berkas[0].status, Status::Selesai);
        assert_eq!(loaded.berkas[1].status, Status::Menunggu);
        assert_eq!(loaded.next_waiting().unwrap().id, b);

        // File alat lain atau rusak tidak dipakai.
        assert!(Queue::load(&path, Tool::Transkrip).berkas.is_empty());
        std::fs::write(&path, "bukan json").unwrap();
        assert!(Queue::load(&path, Tool::Upscaler).berkas.is_empty());
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn numbers_taken_output_names() {
        let folder = temp_folder("nama");
        let first = output_base(&folder, "ktp.v2.jpg", "_4x", &["png"]);
        assert_eq!(first, folder.join("ktp.v2_4x"));
        std::fs::write(with_ext(&first, "png"), "").unwrap();
        let second = output_base(&folder, "ktp.v2.jpg", "_4x", &["png"]);
        assert_eq!(second, folder.join("ktp.v2_4x (2)"));

        // Transkrip: cukup salah satu dari .txt/.srt yang sudah ada.
        std::fs::write(folder.join("rapat.srt"), "").unwrap();
        assert_eq!(
            output_base(&folder, "rapat.mp3", "", &["txt", "srt"]),
            folder.join("rapat (2)")
        );
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn expands_folders_one_level() {
        let folder = temp_folder("folder");
        for name in ["b.PNG", "a.jpg", "catatan.txt"] {
            std::fs::write(folder.join(name), "").unwrap();
        }
        std::fs::create_dir_all(folder.join("sub")).unwrap();
        std::fs::write(folder.join("sub").join("c.jpg"), "").unwrap();

        let found = expand(&[folder.display().to_string()], Tool::Upscaler.extensions());
        let names: Vec<_> = found
            .iter()
            .map(|p| {
                Path::new(p)
                    .file_name()
                    .unwrap()
                    .to_string_lossy()
                    .into_owned()
            })
            .collect();
        assert_eq!(names, ["a.jpg", "b.PNG"]);
        std::fs::remove_dir_all(folder).unwrap();
    }
}
