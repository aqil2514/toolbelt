//! Menjalankan yt-dlp atau ffmpeg: baris stdout dan stderr dibaca bersamaan,
//! prosesnya disimpan di slot supaya bisa dihentikan. Seperti
//! `process::run`, tetapi yt-dlp menulis progres ke stdout.

use std::{
    io::{BufRead, BufReader, Read},
    path::Path,
    process::{Command, Stdio},
    sync::mpsc,
};

use crate::tools::process::Slot;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub const CANCELLED: &str = "Dibatalkan";

pub fn command(exe: &Path) -> Command {
    let mut command = Command::new(exe);
    // yt-dlp.exe dibuat dengan PyInstaller: paksa UTF-8 supaya nama berkas
    // dan judul berhuruf non-ASCII tidak rusak.
    command
        .env("PYTHONUTF8", "1")
        .env("PYTHONIOENCODING", "utf-8")
        .stdin(Stdio::null());
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    command
}

/// Menunggu sampai proses selesai, jadi panggil lewat `spawn_blocking`.
/// `on_line` menerima tiap baris stdout; stderr dikumpulkan dan dikembalikan
/// (sebagai `Ok` bila berhasil, `Err` bila gagal).
pub fn run(
    mut command: Command,
    slot: &Slot,
    mut on_line: impl FnMut(&str),
) -> Result<String, String> {
    command.stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = command
        .spawn()
        .map_err(|e| format!("Program tidak bisa dijalankan: {e}"))?;
    let stdout = child.stdout.take().expect("stdout sudah di-pipe");
    let stderr = child.stderr.take().expect("stderr sudah di-pipe");
    *slot.lock().unwrap() = Some(child);

    let (sender, lines) = mpsc::channel::<(bool, String)>();
    let readers = [
        (false, Box::new(stdout) as Box<dyn Read + Send>),
        (true, Box::new(stderr)),
    ]
    .map(|(is_err, stream)| {
        let sender = sender.clone();
        std::thread::spawn(move || {
            for bytes in BufReader::new(stream).split(b'\n') {
                let Ok(bytes) = bytes else { break };
                let line = String::from_utf8_lossy(&bytes).trim_end().to_string();
                if sender.send((is_err, line)).is_err() {
                    break;
                }
            }
        })
    });
    drop(sender);

    let mut log = String::new();
    for (is_err, line) in lines {
        if is_err {
            log.push_str(&line);
            log.push('\n');
        } else {
            on_line(&line);
        }
    }
    for reader in readers {
        let _ = reader.join();
    }

    // Slot kosong berarti proses sudah dihentikan lewat `process::cancel`.
    let Some(mut child) = slot.lock().unwrap().take() else {
        return Err(CANCELLED.into());
    };
    let status = child.wait().map_err(|e| e.to_string())?;
    if status.success() { Ok(log) } else { Err(log) }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn reads_both_streams() {
        let mut command = Command::new("sh");
        command.args(["-c", "echo satu; echo dua 1>&2; exit 3"]);
        let mut seen = Vec::new();
        let result = run(command, &Slot::default(), |l| seen.push(l.to_string()));
        assert_eq!(result, Err("dua\n".into()));
        assert_eq!(seen, ["satu"]);
    }
}
