//! Model disimpan di folder data aplikasi dan diunduh saat pertama dibutuhkan,
//! supaya installer tetap kecil.

use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
};

use tauri::{AppHandle, Manager, State, ipc::Channel};

pub mod catalog;
mod download;

/// Tanda batal per model yang sedang diunduh.
#[derive(Default)]
pub struct Downloads(Mutex<HashMap<&'static str, Arc<AtomicBool>>>);

pub fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(data.join("models"))
}

/// Path file atau folder model, baik sudah diunduh maupun belum.
pub fn path(app: &AppHandle, model: &catalog::Model) -> Result<PathBuf, String> {
    Ok(folder(app)?.join(model.name()))
}

#[tauri::command]
pub fn model_ready(app: AppHandle, id: String) -> Result<bool, String> {
    Ok(path(&app, catalog::find(&id)?)?.exists())
}

#[tauri::command]
pub async fn download_model(
    app: AppHandle,
    id: String,
    on_progress: Channel<f32>,
    downloads: State<'_, Downloads>,
) -> Result<(), String> {
    let model = catalog::find(&id)?;
    let cancelled = Arc::new(AtomicBool::new(false));
    downloads
        .0
        .lock()
        .unwrap()
        .insert(model.id, cancelled.clone());
    download::download(model, &folder(&app)?, &cancelled, on_progress).await
}

#[tauri::command]
pub fn cancel_download(id: String, downloads: State<'_, Downloads>) {
    if let Some(cancelled) = downloads.0.lock().unwrap().get(id.as_str()) {
        cancelled.store(true, Ordering::Relaxed);
    }
}
