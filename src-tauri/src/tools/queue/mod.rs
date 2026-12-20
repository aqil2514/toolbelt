//! Antrean banyak berkas untuk Upscaler, Hapus Latar, dan Transkrip.
//!
//! Antrean dipegang di sini, bukan di tampilan, supaya tetap jalan walau tab
//! dipindah atau ditutup. Tiap alat punya satu antrean yang dikerjakan satu
//! per satu, karena GPU dan CPU laptop cepat penuh bila dijalankan bersamaan.
//! Antrean disimpan sebagai JSON di folder data aplikasi, jadi bisa
//! dilanjutkan setelah aplikasi dibuka lagi.

pub(crate) mod store;

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{
    AppHandle, Manager,
    ipc::{Channel, InvokeBody, InvokeResponseBody, Request},
};

use super::{models, process, remove_background, transcribe, upscaler};
pub use store::Tool;
use store::{Queue, Status};

const CANCELLED: &str = "Dibatalkan";

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    antrean: Queue,
    berjalan: bool,
    /// Id berkas yang sedang dikerjakan.
    sekarang: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(tag = "jenis", rename_all = "lowercase")]
pub enum Event {
    Antrean { snapshot: Snapshot },
    Progres { id: String, persen: f32 },
}

#[derive(PartialEq)]
enum Phase {
    /// Menunggu proses satu-berkas dari tab lain selesai.
    Waiting,
    /// Program alatnya sedang berjalan untuk berkas ini.
    Working,
}

struct Entry {
    queue: Queue,
    running: bool,
    stop: bool,
    current: Option<(String, Phase)>,
    /// Berkas yang sedang dikerjakan diminta batal.
    cancel: bool,
    watchers: Vec<Channel<Event>>,
}

#[derive(Default)]
pub struct Queues(Mutex<HashMap<Tool, Entry>>);

impl Queues {
    /// Ada antrean yang sedang dikerjakan.
    pub fn busy(&self) -> bool {
        self.0.lock().unwrap().values().any(|entry| entry.running)
    }
}

#[derive(Deserialize)]
struct UpscaleSettings {
    model: String,
    skala: u8,
}

#[derive(Deserialize)]
struct BackgroundSettings {
    /// `None` = transparan.
    warna: Option<[u8; 3]>,
    mode: remove_background::Mode,
    toleransi: u8,
}

#[derive(Deserialize)]
struct TranscribeSettings {
    bahasa: String,
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(data.join("antrean"))
}

fn queue_path(app: &AppHandle, tool: Tool) -> Result<PathBuf, String> {
    Ok(folder(app)?.join(tool.file_name()))
}

fn audio_folder(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(folder(app)?.join("audio"))
}

/// Menjalankan `f` pada antrean alat ini (dibaca dari file bila belum).
/// Bila `f` berhasil, antrean disimpan dan dikirim ke tampilan.
fn with_entry<T>(
    app: &AppHandle,
    tool: Tool,
    f: impl FnOnce(&mut Entry) -> Result<T, String>,
) -> Result<T, String> {
    let path = queue_path(app, tool)?;
    let state = app.state::<Queues>();
    let mut entries = state.0.lock().unwrap();
    let entry = entries.entry(tool).or_insert_with(|| Entry {
        queue: Queue::load(&path, tool),
        running: false,
        stop: false,
        current: None,
        cancel: false,
        watchers: Vec::new(),
    });
    let value = f(entry)?;
    entry.queue.save(&path)?;
    broadcast(entry);
    Ok(value)
}

fn snapshot(entry: &Entry) -> Snapshot {
    Snapshot {
        antrean: entry.queue.clone(),
        berjalan: entry.running,
        sekarang: entry.current.as_ref().map(|(id, _)| id.clone()),
    }
}

/// Kirim keadaan terbaru ke semua tab yang menampilkan antrean ini.
fn broadcast(entry: &mut Entry) {
    let event = Event::Antrean {
        snapshot: snapshot(entry),
    };
    entry
        .watchers
        .retain(|watcher| watcher.send(event.clone()).is_ok());
}

pub(crate) fn slot(app: &AppHandle, tool: Tool) -> process::Slot {
    match tool {
        Tool::Upscaler => app.state::<upscaler::Running>().0.clone(),
        Tool::Transkrip => app.state::<transcribe::Transcriber>().process.clone(),
        // Hapus latar berjalan di dalam aplikasi, tanpa program terpisah.
        Tool::HapusLatar => Default::default(),
    }
}

/// Memeriksa pengaturan sebelum antrean dimulai.
pub(crate) fn check_settings(tool: Tool, settings: &Value) -> Result<(), String> {
    let invalid = |e: serde_json::Error| format!("Pengaturan tidak sah: {e}");
    match tool {
        Tool::Upscaler => {
            let s: UpscaleSettings = serde_json::from_value(settings.clone()).map_err(invalid)?;
            upscaler::build_args::build_args("m", "a", "b", &s.model, s.skala).map(|_| ())
        }
        Tool::HapusLatar => serde_json::from_value::<BackgroundSettings>(settings.clone())
            .map(|_| ())
            .map_err(invalid),
        Tool::Transkrip => {
            let s: TranscribeSettings =
                serde_json::from_value(settings.clone()).map_err(invalid)?;
            transcribe::whisper::build_args("m", "a", "o", &s.bahasa).map(|_| ())
        }
    }
}

/// Mulai mengirim keadaan antrean ke tab ini; keadaannya sekarang dikembalikan.
#[tauri::command]
pub fn queue_watch(
    app: AppHandle,
    alat: Tool,
    on_event: Channel<Event>,
) -> Result<Snapshot, String> {
    with_entry(&app, alat, |entry| {
        entry.watchers.push(on_event);
        Ok(snapshot(entry))
    })
}

/// Berkas yang cocok untuk alat ini dari pilihan berkas atau folder.
#[tauri::command]
pub fn queue_expand(alat: Tool, paths: Vec<String>) -> Vec<String> {
    store::expand(&paths, alat.extensions())
}

/// Menambah gambar ke antrean Upscaler atau Hapus Latar.
#[tauri::command]
pub fn queue_add(app: AppHandle, alat: Tool, paths: Vec<String>) -> Result<Snapshot, String> {
    if alat == Tool::Transkrip {
        return Err("Rekaman ditambahkan lewat queue_add_audio.".into());
    }
    let files = store::expand(&paths, alat.extensions());
    if files.is_empty() {
        return Err("Tidak ada gambar JPG, PNG, atau WebP di pilihan ini.".into());
    }
    with_entry(&app, alat, |entry| {
        for file in files {
            entry.queue.add(file, None);
        }
        Ok(snapshot(entry))
    })
}

/// Menambah satu rekaman ke antrean Transkrip. Isinya WAV 16 kHz yang sudah
/// dikonversi di tampilan; header `sumber` berisi path aslinya (URL-encoded).
#[tauri::command]
pub async fn queue_add_audio(app: AppHandle, request: Request<'_>) -> Result<Snapshot, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Data audio tidak ditemukan.".into());
    };
    let source = request
        .headers()
        .get("sumber")
        .and_then(|v| v.to_str().ok())
        .map(percent_decode)
        .ok_or("Nama berkas asal tidak ada.")?;

    let folder = audio_folder(&app)?;
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let audio = folder.join(format!("{}.wav", store::new_id()));
    std::fs::write(&audio, bytes).map_err(|e| e.to_string())?;
    let audio = audio.display().to_string();

    with_entry(&app, Tool::Transkrip, |entry| {
        if entry.queue.add(source, Some(audio.clone())).is_none() {
            // Sudah ada di antrean.
            let _ = std::fs::remove_file(&audio);
        }
        Ok(snapshot(entry))
    })
}

fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = |b: u8| (b as char).to_digit(16);
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let (Some(h), Some(l)) = (hex(bytes[i + 1]), hex(bytes[i + 2]))
        {
            out.push((h * 16 + l) as u8);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn remove_audio(item: &store::Item) {
    if let Some(audio) = &item.audio {
        let _ = std::fs::remove_file(audio);
    }
}

/// Mengeluarkan satu berkas dari daftar. Yang sedang dikerjakan harus dibatalkan dulu.
#[tauri::command]
pub fn queue_remove(app: AppHandle, alat: Tool, id: String) -> Result<Snapshot, String> {
    with_entry(&app, alat, |entry| {
        if entry
            .current
            .as_ref()
            .is_some_and(|(current, _)| *current == id)
        {
            return Err("Berkas ini sedang diproses. Batalkan dulu.".into());
        }
        if let Some(index) = entry.queue.berkas.iter().position(|i| i.id == id) {
            remove_audio(&entry.queue.berkas.remove(index));
        }
        Ok(snapshot(entry))
    })
}

/// Membuang berkas yang sudah selesai atau gagal dari daftar.
#[tauri::command]
pub fn queue_clear(app: AppHandle, alat: Tool) -> Result<Snapshot, String> {
    with_entry(&app, alat, |entry| {
        entry.queue.berkas.retain(|item| {
            let done = matches!(item.status, Status::Selesai | Status::Gagal);
            if done {
                remove_audio(item);
            }
            !done
        });
        Ok(snapshot(entry))
    })
}

/// Menyimpan pengaturan dan folder tujuan, lalu mulai mengerjakan berkas yang
/// masih menunggu. Pengaturan berlaku untuk semua berkas di antrean.
#[tauri::command]
pub fn queue_start(
    app: AppHandle,
    alat: Tool,
    pengaturan: Value,
    folder_tujuan: String,
    akhiran: String,
) -> Result<Snapshot, String> {
    check_settings(alat, &pengaturan)?;
    if folder_tujuan.trim().is_empty() {
        return Err("Pilih folder tujuan dulu.".into());
    }
    if akhiran.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|']) {
        return Err("Akhiran tidak boleh berisi / \\ : * ? \" < > |".into());
    }
    std::fs::create_dir_all(&folder_tujuan)
        .map_err(|e| format!("Folder tujuan tidak bisa dipakai: {e}"))?;

    let start = with_entry(&app, alat, |entry| {
        if entry.running {
            return Err("Antrean sedang berjalan.".into());
        }
        if entry.queue.next_waiting().is_none() {
            return Err("Tidak ada berkas yang menunggu.".into());
        }
        entry.queue.pengaturan = pengaturan;
        entry.queue.folder_tujuan = folder_tujuan;
        entry.queue.akhiran = akhiran;
        entry.running = true;
        entry.stop = false;
        Ok(snapshot(entry))
    })?;

    std::thread::spawn(move || run(app, alat));
    Ok(start)
}

/// Membatalkan satu berkas: yang menunggu langsung ditandai batal, yang
/// sedang dikerjakan dihentikan.
#[tauri::command]
pub fn queue_cancel(app: AppHandle, alat: Tool, id: String) -> Result<Snapshot, String> {
    let mut kill = false;
    let result = with_entry(&app, alat, |entry| {
        match &entry.current {
            Some((current, phase)) if *current == id => {
                entry.cancel = true;
                kill = *phase == Phase::Working;
            }
            _ => {
                if let Some(item) = entry.queue.item_mut(&id)
                    && item.status == Status::Menunggu
                {
                    item.status = Status::Gagal;
                    item.pesan = Some(CANCELLED.into());
                }
            }
        }
        Ok(snapshot(entry))
    });
    if kill {
        process::cancel(&slot(&app, alat))?;
    }
    result
}

/// Menghentikan antrean. Berkas yang sedang dikerjakan kembali menunggu,
/// jadi antrean bisa dilanjutkan nanti.
#[tauri::command]
pub fn queue_stop(app: AppHandle, alat: Tool) -> Result<Snapshot, String> {
    let mut kill = false;
    let result = with_entry(&app, alat, |entry| {
        if entry.running {
            entry.stop = true;
            kill = matches!(entry.current, Some((_, Phase::Working)));
        }
        Ok(snapshot(entry))
    });
    if kill {
        process::cancel(&slot(&app, alat))?;
    }
    result
}

/// Mengerjakan berkas satu per satu sampai habis atau dihentikan.
fn run(app: AppHandle, tool: Tool) {
    loop {
        // 1. Ambil berkas berikutnya.
        let next = with_entry(&app, tool, |entry| {
            let next = if entry.stop {
                None
            } else {
                entry.queue.next_waiting().cloned()
            };
            match &next {
                Some(item) => {
                    entry.queue.item_mut(&item.id).unwrap().status = Status::Diproses;
                    entry.current = Some((item.id.clone(), Phase::Waiting));
                    entry.cancel = false;
                }
                None => {
                    entry.running = false;
                    entry.stop = false;
                    entry.current = None;
                }
            }
            Ok((
                next,
                entry.queue.pengaturan.clone(),
                PathBuf::from(&entry.queue.folder_tujuan),
                entry.queue.akhiran.clone(),
            ))
        });
        let (item, settings, target, suffix) = match next {
            Ok((Some(item), settings, target, suffix)) => (item, settings, target, suffix),
            Ok((None, ..)) => return,
            Err(_) => {
                // Antrean tidak bisa disimpan; berhenti supaya bisa dimulai lagi.
                with_state(&app, tool, |e| {
                    e.running = false;
                    e.stop = false;
                    e.current = None;
                });
                return;
            }
        };

        // 2. Tunggu bila program alat ini sedang dipakai tab lain.
        let slot = slot(&app, tool);
        let mut interrupted = false;
        while slot.lock().unwrap().is_some() {
            let asked = with_state(&app, tool, |e| e.stop || e.cancel);
            if asked {
                interrupted = true;
                break;
            }
            std::thread::sleep(Duration::from_millis(400));
        }

        // 3. Kerjakan.
        let result = if interrupted {
            Err(CANCELLED.to_string())
        } else {
            with_state(&app, tool, |e| {
                if let Some((_, phase)) = &mut e.current {
                    *phase = Phase::Working;
                }
            });
            let progress = progress_channel(app.clone(), tool, item.id.clone());
            process_item(
                &app, tool, &item, &settings, &target, &suffix, slot, progress,
            )
        };

        // 4. Catat hasilnya.
        let _ = with_entry(&app, tool, |entry| {
            let cancelled = entry.cancel;
            let stopped = entry.stop;
            entry.current = None;
            entry.cancel = false;
            if let Some(record) = entry.queue.item_mut(&item.id) {
                record_result(record, result, cancelled, stopped);
            }
            Ok(())
        });
    }
}

/// Mencatat hasil satu berkas. `cancelled`: berkas ini diminta batal;
/// `stopped`: seluruh antrean diminta berhenti.
fn record_result(
    record: &mut store::Item,
    result: Result<Vec<PathBuf>, String>,
    cancelled: bool,
    stopped: bool,
) {
    match result {
        // Selesai tepat saat dibatalkan: hasilnya dibuang.
        Ok(outputs) if cancelled => {
            remove_files(&outputs);
            record.status = Status::Gagal;
            record.pesan = Some(CANCELLED.into());
        }
        Ok(outputs) => {
            record.status = Status::Selesai;
            record.hasil = outputs.first().map(|p| p.display().to_string());
            record.pesan = None;
            remove_audio(record);
            record.audio = None;
        }
        Err(_) if cancelled => {
            record.status = Status::Gagal;
            record.pesan = Some(CANCELLED.into());
        }
        // Dihentikan semua: berkas ini dikerjakan lagi saat dilanjutkan.
        Err(_) if stopped => {
            record.status = Status::Menunggu;
        }
        Err(message) => {
            record.status = Status::Gagal;
            record.pesan = Some(short_message(&message));
        }
    }
}

/// Seperti `with_entry`, tanpa menyimpan atau mengirim apa pun.
fn with_state<T>(app: &AppHandle, tool: Tool, f: impl FnOnce(&mut Entry) -> T) -> T {
    let state = app.state::<Queues>();
    let mut entries = state.0.lock().unwrap();
    f(entries.get_mut(&tool).expect("antrean sudah dibaca"))
}

/// Channel untuk `process::run`; progresnya diteruskan ke tampilan beserta id berkas.
fn progress_channel(app: AppHandle, tool: Tool, id: String) -> Channel<f32> {
    Channel::new(move |body| {
        let percent = match body {
            InvokeResponseBody::Json(text) => text.parse::<f32>().ok(),
            InvokeResponseBody::Raw(_) => None,
        };
        if let Some(persen) = percent {
            with_state(&app, tool, |entry| {
                let event = Event::Progres {
                    id: id.clone(),
                    persen,
                };
                entry
                    .watchers
                    .retain(|watcher| watcher.send(event.clone()).is_ok());
            });
        }
        Ok(())
    })
}

fn remove_files(paths: &[PathBuf]) {
    for path in paths {
        let _ = std::fs::remove_file(path);
    }
}

/// Pesan error program bisa panjang; yang ditampilkan baris terakhir yang berisi.
pub(crate) fn short_message(message: &str) -> String {
    let line = message
        .lines()
        .rev()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .unwrap_or("Gagal tanpa keterangan.");
    line.chars().take(200).collect()
}

/// Mengerjakan satu berkas. Path hasil yang ditulis dikembalikan, yang utama lebih dulu.
/// Dipakai juga oleh Unduh Media untuk langkah lanjutan.
#[allow(clippy::too_many_arguments)]
pub(crate) fn process_item(
    app: &AppHandle,
    tool: Tool,
    item: &store::Item,
    settings: &Value,
    target: &Path,
    suffix: &str,
    slot: process::Slot,
    progress: Channel<f32>,
) -> Result<Vec<PathBuf>, String> {
    if !Path::new(&item.sumber).exists() && item.audio.is_none() {
        return Err("Berkas asal tidak ditemukan.".into());
    }
    match tool {
        Tool::Upscaler => {
            let s: UpscaleSettings =
                serde_json::from_value(settings.clone()).map_err(|e| e.to_string())?;
            let output = store::with_ext(
                &store::output_base(target, &item.sumber, suffix, &["png"]),
                "png",
            );
            let models = models::path(app, &models::catalog::REALESRGAN)?
                .display()
                .to_string();
            let args = upscaler::build_args::build_args(
                &models,
                &item.sumber,
                &output.display().to_string(),
                &s.model,
                s.skala,
            )?;
            let exe = process::sidecar("realesrgan-ncnn-vulkan.exe")?;
            if let Err(e) = process::run(
                exe,
                args,
                slot,
                upscaler::parse_progress::parse_progress,
                progress,
            ) {
                // Hasil setengah jadi tidak ditinggal di folder tujuan.
                remove_files(std::slice::from_ref(&output));
                return Err(e);
            }
            Ok(vec![output])
        }
        Tool::HapusLatar => {
            let s: BackgroundSettings =
                serde_json::from_value(settings.clone()).map_err(|e| e.to_string())?;
            let output = store::with_ext(
                &store::output_base(target, &item.sumber, suffix, &["png"]),
                "png",
            );
            let models = models::folder(app)?;
            remove_background::run(
                &models,
                &item.sumber,
                output.display().to_string(),
                s.warna,
                s.mode,
                s.toleransi,
            )?;
            Ok(vec![output])
        }
        Tool::Transkrip => {
            let s: TranscribeSettings =
                serde_json::from_value(settings.clone()).map_err(|e| e.to_string())?;
            let audio = item
                .audio
                .as_deref()
                .filter(|a| Path::new(a).exists())
                .ok_or("Audio sementara hilang. Hapus berkas ini lalu tambahkan lagi.")?;
            let base = store::output_base(target, &item.sumber, suffix, &["txt", "srt"]);
            let args = transcribe::whisper::build_args(
                &models::path(app, &models::catalog::WHISPER)?
                    .display()
                    .to_string(),
                audio,
                &base.display().to_string(),
                &s.bahasa,
            )?;
            let exe = process::sidecar("whisper-cli.exe")?;
            let outputs = vec![store::with_ext(&base, "txt"), store::with_ext(&base, "srt")];
            if let Err(e) = process::run(
                exe,
                args,
                slot,
                transcribe::whisper::parse_progress,
                progress,
            ) {
                remove_files(&outputs);
                return Err(e);
            }
            Ok(outputs)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_source_header() {
        assert_eq!(
            percent_decode("D%3A%5CFoto%5Crapat%20pagi.mp3"),
            "D:\\Foto\\rapat pagi.mp3"
        );
        assert_eq!(percent_decode("%E2%9C%93%"), "✓%");
    }

    fn item() -> store::Item {
        store::Item {
            id: "a".into(),
            sumber: "a.jpg".into(),
            audio: None,
            status: Status::Diproses,
            hasil: None,
            pesan: None,
        }
    }

    #[test]
    fn records_each_outcome() {
        let mut done = item();
        record_result(&mut done, Ok(vec!["x/a_4x.png".into()]), false, false);
        assert_eq!(done.status, Status::Selesai);
        assert_eq!(done.hasil.as_deref(), Some("x/a_4x.png"));

        let mut failed = item();
        record_result(
            &mut failed,
            Err("log\nvkCreateInstance failed".into()),
            false,
            false,
        );
        assert_eq!(failed.status, Status::Gagal);
        assert_eq!(failed.pesan.as_deref(), Some("vkCreateInstance failed"));

        // Dihentikan semua: kembali menunggu supaya bisa dilanjutkan.
        let mut stopped = item();
        record_result(&mut stopped, Err(CANCELLED.into()), false, true);
        assert_eq!(stopped.status, Status::Menunggu);

        // Dibatalkan satu: gagal dengan pesan, walau antrean juga berhenti.
        let mut cancelled = item();
        record_result(&mut cancelled, Err(CANCELLED.into()), true, true);
        assert_eq!(cancelled.status, Status::Gagal);
        assert_eq!(cancelled.pesan.as_deref(), Some(CANCELLED));

        // Selesai tepat saat dibatalkan: hasilnya dihapus.
        let file = std::env::temp_dir().join(format!("toolbelt-batal-{}.png", std::process::id()));
        std::fs::write(&file, "").unwrap();
        let mut late = item();
        record_result(&mut late, Ok(vec![file.clone()]), true, false);
        assert_eq!(late.status, Status::Gagal);
        assert!(!file.exists());
    }

    #[test]
    fn keeps_the_last_error_line() {
        assert_eq!(short_message("baris satu\nbaris dua\n\n"), "baris dua");
        assert_eq!(short_message(""), "Gagal tanpa keterangan.");
    }

    #[test]
    fn checks_settings_per_tool() {
        let upscale = serde_json::json!({ "model": "realesrgan-x4plus", "skala": 4 });
        assert!(check_settings(Tool::Upscaler, &upscale).is_ok());
        let wrong_scale = serde_json::json!({ "model": "realesrgan-x4plus", "skala": 2 });
        assert!(check_settings(Tool::Upscaler, &wrong_scale).is_err());

        let background = serde_json::json!({ "warna": null, "mode": "portrait", "toleransi": 25 });
        assert!(check_settings(Tool::HapusLatar, &background).is_ok());
        let bad_mode = serde_json::json!({ "warna": [255, 0, 0], "mode": "x", "toleransi": 25 });
        assert!(check_settings(Tool::HapusLatar, &bad_mode).is_err());

        assert!(check_settings(Tool::Transkrip, &serde_json::json!({ "bahasa": "id" })).is_ok());
        assert!(check_settings(Tool::Transkrip, &serde_json::json!({ "bahasa": "xx" })).is_err());
    }
}
