//! Halaman pengaturan: lokasi folder model dan daftar model yang terunduh.

use std::{
    fs,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use super::{Downloads, catalog};

#[derive(Default, Serialize, Deserialize)]
struct Settings {
    /// None = folder bawaan.
    models_folder: Option<PathBuf>,
}

fn settings_file(app: &AppHandle) -> Result<PathBuf, String> {
    let config = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(config.join("settings.json"))
}

fn load(app: &AppHandle) -> Settings {
    // Belum ada atau rusak: pakai bawaan.
    settings_file(app)
        .ok()
        .and_then(|file| fs::read(file).ok())
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn store(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    let file = settings_file(app)?;
    fs::create_dir_all(file.parent().expect("file pengaturan punya folder"))
        .map_err(|e| e.to_string())?;
    let json = serde_json::to_vec_pretty(settings).map_err(|e| e.to_string())?;
    fs::write(file, json).map_err(|e| e.to_string())
}

fn default_folder(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(data.join("models"))
}

pub fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    match load(app).models_folder {
        Some(folder) => Ok(folder),
        None => default_folder(app),
    }
}

/// Ukuran file, atau total isi folder. None jika tidak ada.
fn size_of(path: &Path) -> Option<u64> {
    let metadata = fs::metadata(path).ok()?;
    if metadata.is_file() {
        return Some(metadata.len());
    }
    let entries = fs::read_dir(path).ok()?;
    Some(entries.flatten().filter_map(|e| size_of(&e.path())).sum())
}

fn remove(path: &Path) -> std::io::Result<()> {
    if path.is_dir() {
        fs::remove_dir_all(path)
    } else {
        fs::remove_file(path)
    }
}

/// Menyalin file atau folder. Nama aslinya baru muncul setelah utuh.
fn copy(source: &Path, destination: &Path) -> std::io::Result<()> {
    let mut temp = destination.as_os_str().to_owned();
    temp.push(".moving");
    let temp = PathBuf::from(temp);

    if source.is_dir() {
        fs::create_dir_all(&temp)?;
        for entry in fs::read_dir(source)? {
            let entry = entry?;
            fs::copy(entry.path(), temp.join(entry.file_name()))?;
        }
    } else {
        fs::copy(source, &temp)?;
    }
    fs::rename(temp, destination)
}

/// Menyalin semua model ke `to`. Hasilnya daftar file asal yang sudah punya
/// salinan baru; model yang di tujuan sudah ada tidak disentuh.
fn copy_models<'a>(
    from: &Path,
    to: &Path,
    names: impl Iterator<Item = &'a str>,
) -> Result<Vec<PathBuf>, String> {
    fs::create_dir_all(to).map_err(|e| format!("Folder tidak bisa dibuat: {e}"))?;

    let mut copied = Vec::new();
    for name in names {
        let source = from.join(name);
        let destination = to.join(name);
        if !source.exists() || destination.exists() {
            continue;
        }
        copy(&source, &destination).map_err(|e| format!("Gagal memindahkan {name}: {e}"))?;
        copied.push(source);
    }
    Ok(copied)
}

#[derive(Serialize)]
pub struct ModelInfo {
    id: &'static str,
    /// None = belum diunduh.
    size: Option<u64>,
}

#[derive(Serialize)]
pub struct ModelsInfo {
    folder: String,
    is_default: bool,
    models: Vec<ModelInfo>,
}

#[tauri::command]
pub fn models_info(app: AppHandle) -> Result<ModelsInfo, String> {
    let folder = folder(&app)?;
    let models = catalog::ALL
        .into_iter()
        .map(|m| ModelInfo {
            id: m.id,
            size: size_of(&folder.join(m.name())),
        })
        .collect();
    Ok(ModelsInfo {
        is_default: load(&app).models_folder.is_none(),
        folder: folder.display().to_string(),
        models,
    })
}

fn ensure_idle(downloads: &Downloads) -> Result<(), String> {
    if downloads.0.lock().unwrap().is_empty() {
        Ok(())
    } else {
        Err("Tunggu sampai unduhan model selesai.".into())
    }
}

/// `path` None = kembali ke folder bawaan. Model yang sudah ada ikut pindah.
#[tauri::command]
pub async fn set_models_folder(
    app: AppHandle,
    path: Option<String>,
    downloads: State<'_, Downloads>,
) -> Result<(), String> {
    ensure_idle(&downloads)?;
    let from = folder(&app)?;
    let settings = Settings {
        models_folder: path.map(PathBuf::from),
    };
    let to = match &settings.models_folder {
        Some(folder) => folder.clone(),
        None => default_folder(&app)?,
    };

    tauri::async_runtime::spawn_blocking(move || {
        let names = catalog::ALL.into_iter().map(|m| m.name());
        let copied = copy_models(&from, &to, names)?;
        // Yang lama baru dihapus setelah lokasi baru tersimpan.
        store(&app, &settings)?;
        for old in copied {
            let _ = remove(&old);
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn delete_model(
    app: AppHandle,
    id: String,
    downloads: State<'_, Downloads>,
) -> Result<(), String> {
    ensure_idle(&downloads)?;
    let path = folder(&app)?.join(catalog::find(&id)?.name());
    remove(&path).map_err(|e| format!("Gagal menghapus model: {e}"))
}

#[tauri::command]
pub fn open_models_folder(app: AppHandle) -> Result<(), String> {
    let folder = folder(&app)?;
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    tauri_plugin_opener::open_path(folder, None::<&str>).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn copies_only_what_the_destination_lacks() {
        let root = std::env::temp_dir().join("toolbelt-test-move");
        let _ = fs::remove_dir_all(&root);
        let (from, to) = (root.join("lama"), root.join("baru"));
        fs::create_dir_all(from.join("paket")).unwrap();
        fs::create_dir_all(&to).unwrap();
        fs::write(from.join("a.onnx"), b"a").unwrap();
        fs::write(from.join("b.onnx"), b"lama").unwrap();
        fs::write(to.join("b.onnx"), b"baru").unwrap();
        fs::write(from.join("paket/c.bin"), b"c").unwrap();

        let names = ["a.onnx", "b.onnx", "paket", "tidak-ada"];
        let copied = copy_models(&from, &to, names.into_iter()).unwrap();

        assert_eq!(copied, [from.join("a.onnx"), from.join("paket")]);
        assert_eq!(fs::read(to.join("b.onnx")).unwrap(), b"baru");
        assert_eq!(fs::read(to.join("paket/c.bin")).unwrap(), b"c");
        assert_eq!(size_of(&to), Some(6));
        // Folder yang sama: tidak ada yang disalin, jadi tidak ada yang dihapus.
        assert!(
            copy_models(&from, &from, names.into_iter())
                .unwrap()
                .is_empty()
        );
        fs::remove_dir_all(root).unwrap();
    }
}
