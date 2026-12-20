//! Satu proses untuk tiap link: unduh, lalu langkah lanjutan yang dipilih
//! (Upscaler, Hapus Latar, Transkrip) berurutan, lalu hasil akhir disimpan.
//!
//! Langkah lanjutan memakai `queue::process_item`, fungsi yang sama dengan
//! antrean tiap alat, jadi hasilnya sama persis dengan memakai alatnya
//! langsung. Hasil antara disimpan di cache untuk pratinjau per langkah.

use std::{
    fs,
    path::{Path, PathBuf},
    sync::atomic::Ordering,
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{
    AppHandle, Manager,
    ipc::{Channel, InvokeResponseBody},
};

use super::{
    Media,
    proses::{self, CANCELLED},
    ytdlp::{self, Download},
};
use crate::tools::queue::{self, Tool, store};

/// Langkah lanjutan maksimal per link.
const MAX_STEPS: usize = 4;
/// Pratinjau transkrip yang dikirim ke tampilan.
const PREVIEW_CHARS: usize = 4000;

#[derive(Deserialize)]
pub struct Step {
    pub tool: Tool,
    /// Bentuknya sama dengan pengaturan antrean alat itu.
    #[serde(default)]
    pub settings: Value,
}

#[derive(Deserialize)]
pub struct Link {
    pub id: String,
    pub url: String,
    pub download: Download,
    #[serde(default)]
    pub steps: Vec<Step>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Job {
    pub links: Vec<Link>,
    pub output_folder: String,
}

/// `step` 0 = unduhan; 1, 2, ... = langkah lanjutan sesuai urutan.
#[derive(Serialize, Clone)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Event {
    Started {
        link: String,
        step: usize,
    },
    Progress {
        link: String,
        percent: f32,
    },
    Done {
        link: String,
        step: usize,
        files: Vec<String>,
        /// Isi transkrip untuk pratinjau.
        text: Option<String>,
        note: Option<String>,
    },
    Failed {
        link: String,
        step: usize,
        message: String,
    },
}

/// Transkrip: simpan .txt, .srt, atau keduanya.
fn transcript_outputs(settings: &Value) -> Result<(bool, bool), String> {
    match settings["format"].as_str().unwrap_or("both") {
        "txt" => Ok((true, false)),
        "srt" => Ok((false, true)),
        "both" => Ok((true, true)),
        other => Err(format!("Format transkrip tidak dikenal: {other}")),
    }
}

/// Akhiran nama berkas hasil tiap langkah, mis. "-4x" atau "-transparan".
fn suffix(step: &Step) -> String {
    match step.tool {
        Tool::Upscaler => format!("-{}x", step.settings["skala"].as_u64().unwrap_or(4)),
        Tool::HapusLatar if step.settings["warna"].is_null() => "-transparan".into(),
        Tool::HapusLatar => "-latar".into(),
        Tool::Transkrip => String::new(),
    }
}

fn tool_name(tool: Tool) -> &'static str {
    match tool {
        Tool::Upscaler => "Upscaler",
        Tool::HapusLatar => "Hapus Latar",
        Tool::Transkrip => "Transkrip",
    }
}

/// Memeriksa seluruh pekerjaan sebelum mulai, supaya tidak gagal di tengah.
pub fn check(job: &Job) -> Result<(), String> {
    if job.output_folder.trim().is_empty() {
        return Err("Pilih folder tujuan dulu.".into());
    }
    if job.links.is_empty() {
        return Err("Belum ada link.".into());
    }
    for link in &job.links {
        ytdlp::check_url(&link.url)?;
        if link.steps.len() > MAX_STEPS {
            return Err(format!("Paling banyak {MAX_STEPS} langkah per link."));
        }
        for step in &link.steps {
            queue::check_settings(step.tool, &step.settings)?;
            if step.tool == Tool::Transkrip {
                transcript_outputs(&step.settings)?;
            }
        }
    }
    Ok(())
}

fn extension_of(path: &Path) -> String {
    path.extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default()
}

/// Berkas hasil unduhan, tanpa sisa unduhan yang belum selesai.
fn downloaded_files(folder: &Path) -> Vec<PathBuf> {
    let mut files: Vec<PathBuf> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file())
        .filter(|p| !matches!(extension_of(p).as_str(), "part" | "ytdl" | "temp" | "tmp"))
        .collect();
    files.sort();
    files
}

/// Memindahkan `file` ke `folder` tanpa menimpa berkas yang sudah ada.
/// Bila beda drive, berkas disalin lalu yang lama dihapus.
fn move_into(file: &Path, folder: &Path) -> Result<PathBuf, String> {
    let ext = extension_of(file);
    let base = store::output_base(folder, &file.to_string_lossy(), "", &[ext.as_str()]);
    let destination = store::with_ext(&base, &ext);
    if fs::rename(file, &destination).is_err() {
        fs::copy(file, &destination).map_err(|e| format!("Gagal menyimpan berkas: {e}"))?;
        let _ = fs::remove_file(file);
    }
    Ok(destination)
}

fn allow(app: &AppHandle, files: &[PathBuf]) {
    let scope = app.asset_protocol_scope();
    for file in files {
        let _ = scope.allow_file(file);
    }
}

fn strings(files: &[PathBuf]) -> Vec<String> {
    files.iter().map(|f| f.display().to_string()).collect()
}

fn unique_name() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or_default()
}

/// Channel progres untuk `process::run` alat lain, diteruskan dengan id link.
fn progress_channel(events: Channel<Event>, link: String) -> Channel<f32> {
    Channel::new(move |body| {
        if let InvokeResponseBody::Json(text) = body
            && let Ok(percent) = text.parse::<f32>()
        {
            let _ = events.send(Event::Progress {
                link: link.clone(),
                percent,
            });
        }
        Ok(())
    })
}

struct Context<'a> {
    app: &'a AppHandle,
    media: &'a Media,
    events: &'a Channel<Event>,
    work: PathBuf,
}

impl Context<'_> {
    fn cancelled(&self) -> bool {
        self.media.cancel.load(Ordering::Relaxed)
    }
}

/// Mengerjakan semua link satu per satu. Berhenti bila dibatalkan.
pub fn run(app: &AppHandle, job: Job, events: &Channel<Event>) -> Result<(), String> {
    let media = app.state::<Media>();
    let target = PathBuf::from(&job.output_folder);
    fs::create_dir_all(&target).map_err(|e| format!("Folder tujuan tidak bisa dipakai: {e}"))?;

    for link in &job.links {
        if media.cancel.load(Ordering::Relaxed) {
            break;
        }
        let work = super::work_folder(app)?.join(unique_name().to_string());
        let context = Context {
            app,
            media: &media,
            events,
            work,
        };
        if let Err((step, message)) = run_link(&context, link, &target) {
            let _ = events.send(Event::Failed {
                link: link.id.clone(),
                step,
                message: if context.cancelled() {
                    CANCELLED.into()
                } else {
                    message
                },
            });
        }
    }
    Ok(())
}

fn run_link(context: &Context, link: &Link, target: &Path) -> Result<(), (usize, String)> {
    let send = |event| {
        let _ = context.events.send(event);
    };

    // 0. Unduh ke folder kerja, lalu pindahkan ke folder tujuan.
    send(Event::Started {
        link: link.id.clone(),
        step: 0,
    });
    let files = download(context, link).map_err(|e| (0, e))?;
    let mut current = files
        .iter()
        .map(|f| move_into(f, target))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| (0, e))?;
    allow(context.app, &current);
    send(Event::Done {
        link: link.id.clone(),
        step: 0,
        files: strings(&current),
        text: None,
        note: None,
    });

    // 1.. Langkah lanjutan. Hanya langkah terakhir yang menulis ke tujuan.
    for (index, step) in link.steps.iter().enumerate() {
        let number = index + 1;
        if context.cancelled() {
            return Err((number, CANCELLED.into()));
        }
        send(Event::Started {
            link: link.id.clone(),
            step: number,
        });
        let output = if number == link.steps.len() {
            target.to_path_buf()
        } else {
            context.work.join(format!("langkah-{number}"))
        };
        fs::create_dir_all(&output).map_err(|e| (number, e.to_string()))?;

        let mut next = Vec::new();
        let mut produced = Vec::new();
        let mut skipped = Vec::new();
        let mut text = None;
        for input in &current {
            let ext = extension_of(input);
            if !step.tool.extensions().contains(&ext.as_str()) {
                // Berkas yang tidak cocok diteruskan apa adanya.
                skipped.push(ext.to_uppercase());
                next.push(input.clone());
                continue;
            }
            let outputs = run_step(context, link, step, input, &output).map_err(|e| (number, e))?;
            if step.tool == Tool::Transkrip {
                text = read_preview(&outputs);
            }
            next.extend(outputs.first().cloned());
            produced.extend(outputs);
        }

        let note = (!skipped.is_empty()).then(|| {
            format!(
                "{} berkas dilewati karena {} tidak bisa diproses {}.",
                skipped.len(),
                skipped.join(", "),
                tool_name(step.tool)
            )
        });
        allow(context.app, &produced);
        send(Event::Done {
            link: link.id.clone(),
            step: number,
            files: strings(&produced),
            text,
            note,
        });
        current = next;
    }
    Ok(())
}

fn download(context: &Context, link: &Link) -> Result<Vec<PathBuf>, String> {
    let folder = context.work.join("unduhan");
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let ffmpeg = super::ffmpeg_folder(context.app)?;
    let args = ytdlp::download_args(
        &link.url,
        &link.download,
        &ffmpeg.display().to_string(),
        &folder.display().to_string(),
    )?;

    let mut command = proses::command(&super::yt_dlp_exe(context.app)?);
    command.args(args);
    let id = link.id.clone();
    proses::run(command, &context.media.slot, |line| {
        if let Some(percent) = ytdlp::parse_progress(line) {
            let _ = context.events.send(Event::Progress {
                link: id.clone(),
                percent,
            });
        }
    })
    .map_err(|log| {
        if log == CANCELLED {
            log
        } else {
            ytdlp::error_message(&log)
        }
    })?;

    let files = downloaded_files(&folder);
    if files.is_empty() {
        return Err("Tidak ada berkas yang terunduh dari link ini.".into());
    }
    Ok(files)
}

/// Mengubah rekaman menjadi WAV 16 kHz mono untuk whisper.
fn to_wav(context: &Context, input: &Path) -> Result<PathBuf, String> {
    let wav = context.work.join(format!("audio-{}.wav", unique_name()));
    let mut command = proses::command(&super::ffmpeg_folder(context.app)?.join("ffmpeg.exe"));
    command
        .args(["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i"])
        .arg(input)
        .args(["-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le"])
        .arg(&wav);
    proses::run(command, &context.media.slot, |_| {}).map_err(|log| {
        if log == CANCELLED {
            log
        } else {
            format!(
                "Suara tidak bisa diambil dari berkas ini: {}",
                queue::short_message(&log)
            )
        }
    })?;
    Ok(wav)
}

fn run_step(
    context: &Context,
    link: &Link,
    step: &Step,
    input: &Path,
    output: &Path,
) -> Result<Vec<PathBuf>, String> {
    let slot = queue::slot(context.app, step.tool);
    if slot.lock().unwrap().is_some() {
        return Err(format!(
            "{} sedang dipakai di tab lain. Coba lagi setelah selesai.",
            tool_name(step.tool)
        ));
    }

    let audio = match step.tool {
        Tool::Transkrip => Some(to_wav(context, input)?.display().to_string()),
        _ => None,
    };
    let item = store::Item {
        id: link.id.clone(),
        sumber: input.display().to_string(),
        audio: audio.clone(),
        status: store::Status::Diproses,
        hasil: None,
        pesan: None,
    };

    *context.media.step.lock().unwrap() = Some(step.tool);
    let result = queue::process_item(
        context.app,
        step.tool,
        &item,
        &step.settings,
        output,
        &suffix(step),
        slot,
        progress_channel(context.events.clone(), link.id.clone()),
    );
    *context.media.step.lock().unwrap() = None;
    if let Some(audio) = audio {
        let _ = fs::remove_file(audio);
    }
    let outputs = result.map_err(|e| queue::short_message(&e))?;

    if step.tool != Tool::Transkrip {
        return Ok(outputs);
    }
    // Transkrip menulis .txt dan .srt; yang tidak diminta dihapus.
    let (txt, srt) = transcript_outputs(&step.settings)?;
    Ok(outputs
        .into_iter()
        .filter(|path| {
            let keep = match extension_of(path).as_str() {
                "txt" => txt,
                "srt" => srt,
                _ => true,
            };
            if !keep {
                let _ = fs::remove_file(path);
            }
            keep
        })
        .collect())
}

/// Isi transkrip untuk pratinjau: .srt bila ada, kalau tidak .txt.
fn read_preview(outputs: &[PathBuf]) -> Option<String> {
    let file = outputs
        .iter()
        .find(|p| extension_of(p) == "srt")
        .or_else(|| outputs.first())?;
    let bytes = fs::read(file).ok()?;
    Some(
        String::from_utf8_lossy(&bytes)
            .chars()
            .take(PREVIEW_CHARS)
            .collect(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn step(tool: Tool, settings: Value) -> Step {
        Step { tool, settings }
    }

    #[test]
    fn names_outputs_per_step() {
        assert_eq!(
            suffix(&step(Tool::Upscaler, json!({"model": "m", "skala": 2}))),
            "-2x"
        );
        assert_eq!(
            suffix(&step(Tool::HapusLatar, json!({"warna": null}))),
            "-transparan"
        );
        assert_eq!(
            suffix(&step(Tool::HapusLatar, json!({"warna": [0, 0, 255]}))),
            "-latar"
        );
        assert_eq!(suffix(&step(Tool::Transkrip, json!({}))), "");
    }

    #[test]
    fn checks_the_whole_job_first() {
        let job = |url: &str, steps: Value| -> Job {
            serde_json::from_value(json!({
                "outputFolder": "D:/Hasil",
                "links": [{"id": "1", "url": url, "download": {"mode": "video"}, "steps": steps}]
            }))
            .unwrap()
        };
        assert!(check(&job("https://a.b/c", json!([]))).is_ok());
        assert!(check(&job("file:///c", json!([]))).is_err());
        let good = json!([{"tool": "transkrip", "settings": {"bahasa": "id", "format": "srt"}}]);
        assert!(check(&job("https://a.b/c", good)).is_ok());
        let bad_format =
            json!([{"tool": "transkrip", "settings": {"bahasa": "id", "format": "doc"}}]);
        assert!(check(&job("https://a.b/c", bad_format)).is_err());
        let bad_scale =
            json!([{"tool": "upscaler", "settings": {"model": "realesrgan-x4plus", "skala": 2}}]);
        assert!(check(&job("https://a.b/c", bad_scale)).is_err());
    }

    #[test]
    fn lists_only_finished_downloads_and_moves_without_overwriting() {
        let folder = std::env::temp_dir().join(format!("toolbelt-media-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        let source = folder.join("unduhan");
        let target = folder.join("tujuan");
        fs::create_dir_all(&source).unwrap();
        fs::create_dir_all(&target).unwrap();
        for name in ["b.mp4", "a.jpg", "c.mp4.part", "d.ytdl"] {
            fs::write(source.join(name), "isi").unwrap();
        }
        let files = downloaded_files(&source);
        assert_eq!(files, [source.join("a.jpg"), source.join("b.mp4")]);

        fs::write(target.join("a.jpg"), "lama").unwrap();
        let moved = move_into(&files[0], &target).unwrap();
        assert_eq!(moved, target.join("a (2).jpg"));
        assert_eq!(fs::read_to_string(target.join("a.jpg")).unwrap(), "lama");
        fs::remove_dir_all(folder).unwrap();
    }
}
