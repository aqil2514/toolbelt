//! Menjalankan sidecar yang melaporkan progres lewat stderr dan bisa dibatalkan.

use std::{
    io::{BufRead, BufReader},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
};

use tauri::ipc::Channel;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Tempat proses yang sedang berjalan, supaya bisa dihentikan.
pub type Slot = Arc<Mutex<Option<Child>>>;

// Tauri menaruh sidecar di folder yang sama dengan aplikasi, baik saat dev
// maupun setelah diinstall.
pub fn sidecar(name: &str) -> Result<String, String> {
    let app = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(app.with_file_name(name).to_string_lossy().into_owned())
}

/// Menunggu sampai proses selesai, jadi panggil lewat `spawn_blocking`.
/// Baris stderr yang bukan progres dikumpulkan untuk pesan error.
pub fn run(
    exe: String,
    args: Vec<String>,
    slot: Slot,
    parse_progress: fn(&str) -> Option<f32>,
    on_progress: Channel<f32>,
) -> Result<(), String> {
    let mut command = Command::new(exe);
    command
        .args(args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped());

    // cegah jendela konsol muncul di build rilis
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);

    let mut child = command.spawn().map_err(|e| e.to_string())?;

    let mut log = String::new();
    let stderr = BufReader::new(child.stderr.take().expect("stderr sudah di-pipe"));
    *slot.lock().unwrap() = Some(child);

    for bytes in stderr.split(b'\n') {
        let bytes = bytes.map_err(|e| e.to_string())?;
        let line = String::from_utf8_lossy(&bytes);
        match parse_progress(&line) {
            Some(percent) => {
                let _ = on_progress.send(percent);
            }
            None => {
                log.push_str(&line);
                log.push('\n');
            }
        }
    }

    let Some(mut child) = slot.lock().unwrap().take() else {
        return Err("Dibatalkan".to_string());
    };

    let status = child.wait().map_err(|e| e.to_string())?;

    if status.success() { Ok(()) } else { Err(log) }
}

pub fn cancel(slot: &Slot) -> Result<(), String> {
    if let Some(mut child) = slot.lock().unwrap().take() {
        child.kill().map_err(|e| e.to_string())?;
        child.wait().map_err(|e| e.to_string())?;
    }
    Ok(())
}
