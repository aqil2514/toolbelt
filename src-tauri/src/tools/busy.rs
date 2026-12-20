//! Dipakai sebelum memasang pembaruan: aplikasi ditutup saat memasang, jadi
//! tidak boleh ada proses yang terpotong.

use tauri::State;

use super::{media, models, process, queue, transcribe, upscaler};

fn occupied(slot: &process::Slot) -> bool {
    slot.lock().unwrap().is_some()
}

/// Apakah masih ada proses atau unduhan yang berjalan di sisi Rust.
#[tauri::command]
pub fn app_busy(
    upscaler: State<'_, upscaler::Running>,
    transcriber: State<'_, transcribe::Transcriber>,
    downloads: State<'_, models::Downloads>,
    media: State<'_, media::Media>,
    queues: State<'_, queue::Queues>,
) -> bool {
    occupied(&upscaler.0)
        || occupied(&transcriber.process)
        || downloads.busy()
        || media.busy()
        || queues.busy()
}
