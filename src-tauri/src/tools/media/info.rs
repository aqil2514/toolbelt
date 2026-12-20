//! Ringkasan JSON `yt-dlp -J` untuk tampilan: judul, jenis media, kualitas.

use serde::Serialize;
use serde_json::Value;

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Image,
    Video,
    Audio,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Info {
    pub title: String,
    pub site: String,
    pub thumbnail: Option<String>,
    /// Detik.
    pub duration: Option<f64>,
    pub kind: Kind,
    /// Jumlah media; lebih dari satu untuk album atau carousel.
    pub count: usize,
    pub extension: Option<String>,
    /// Tinggi video yang tersedia, terbesar dulu.
    pub heights: Vec<u32>,
    /// Gambarnya hanya ada sebagai sampul (unduh dengan mode `thumbnail`).
    pub from_thumbnail: bool,
}

pub const IMAGE_EXTENSIONS: [&str; 6] = ["jpg", "jpeg", "png", "webp", "gif", "avif"];
const AUDIO_EXTENSIONS: [&str; 8] = ["mp3", "m4a", "wav", "ogg", "opus", "flac", "aac", "weba"];

fn text(value: &Value) -> Option<String> {
    value
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
}

fn has_codec(format: &Value, key: &str) -> bool {
    format[key].as_str().is_some_and(|c| c != "none")
}

/// Jenis satu entri, plus apakah gambarnya hanya ada di sampul.
fn kind_of(entry: &Value) -> (Kind, bool) {
    let ext = entry["ext"]
        .as_str()
        .unwrap_or_default()
        .to_ascii_lowercase();
    let formats = entry["formats"]
        .as_array()
        .map(Vec::as_slice)
        .unwrap_or(&[]);

    if IMAGE_EXTENSIONS.contains(&ext.as_str()) {
        return (Kind::Image, false);
    }
    if formats.is_empty() && entry["url"].is_null() {
        // Tidak ada media sama sekali; yang bisa diambil hanya sampulnya.
        let has_thumbnail = entry["thumbnails"]
            .as_array()
            .is_some_and(|t| !t.is_empty())
            || entry["thumbnail"].is_string();
        if has_thumbnail {
            return (Kind::Image, true);
        }
    }
    let video = formats
        .iter()
        .any(|f| has_codec(f, "vcodec") || f["height"].as_u64().is_some_and(|h| h > 0));
    let audio_only = !formats.is_empty()
        && formats
            .iter()
            .all(|f| f["vcodec"].as_str() == Some("none") && !f["height"].is_u64());
    if !video && (audio_only || AUDIO_EXTENSIONS.contains(&ext.as_str())) {
        return (Kind::Audio, false);
    }
    (Kind::Video, false)
}

pub fn summarize(json: &Value) -> Result<Info, String> {
    let entries: Vec<&Value> = match json["entries"].as_array() {
        Some(list) => list.iter().filter(|e| e.is_object()).collect(),
        None => vec![json],
    };
    let first = *entries
        .first()
        .ok_or("Link ini tidak berisi media yang bisa diunduh.")?;
    let (kind, from_thumbnail) = kind_of(first);

    let mut heights: Vec<u32> = entries
        .iter()
        .flat_map(|e| e["formats"].as_array().into_iter().flatten())
        .filter(|f| has_codec(f, "vcodec") || f["vcodec"].is_null())
        .filter_map(|f| f["height"].as_u64())
        .filter_map(|h| u32::try_from(h).ok())
        .filter(|h| *h > 0)
        .collect();
    heights.sort_unstable_by(|a, b| b.cmp(a));
    heights.dedup();

    let thumbnail = text(&first["thumbnail"])
        .or_else(|| text(&json["thumbnail"]))
        .or_else(|| {
            first["thumbnails"]
                .as_array()
                .and_then(|t| t.last())
                .and_then(|t| text(&t["url"]))
        });

    Ok(Info {
        title: text(&json["title"])
            .or_else(|| text(&first["title"]))
            .unwrap_or_else(|| "Tanpa judul".into()),
        site: text(&json["extractor_key"])
            .or_else(|| text(&first["extractor_key"]))
            .unwrap_or_default(),
        thumbnail: thumbnail.filter(|t| t.starts_with("https://") || t.starts_with("http://")),
        duration: first["duration"].as_f64(),
        kind,
        count: entries.len(),
        extension: text(&first["ext"]).filter(|e| e != "NA"),
        heights,
        from_thumbnail,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn direct_image_link() {
        let info = summarize(
            &json!({"title": "foto", "ext": "jpg", "url": "https://x/foto.jpg",
            "extractor_key": "Generic"}),
        )
        .unwrap();
        assert_eq!(info.kind, Kind::Image);
        assert!(!info.from_thumbnail);
    }

    #[test]
    fn pinterest_image_pin_uses_thumbnail() {
        let info = summarize(&json!({"title": "pin", "formats": [], "extractor_key": "Pinterest",
            "thumbnails": [{"url": "https://i.pinimg.com/236x/a.jpg"}, {"url": "https://i.pinimg.com/originals/a.jpg"}]}))
        .unwrap();
        assert_eq!(info.kind, Kind::Image);
        assert!(info.from_thumbnail);
        assert_eq!(
            info.thumbnail.as_deref(),
            Some("https://i.pinimg.com/originals/a.jpg")
        );
    }

    #[test]
    fn video_lists_heights() {
        let info = summarize(
            &json!({"title": "v", "ext": "mp4", "duration": 42.0, "formats": [
            {"vcodec": "avc1", "acodec": "none", "height": 720},
            {"vcodec": "none", "acodec": "mp4a", "height": null},
            {"vcodec": "avc1", "acodec": "mp4a", "height": 1080},
            {"vcodec": "avc1", "acodec": "none", "height": 720}]}),
        )
        .unwrap();
        assert_eq!(info.kind, Kind::Video);
        assert_eq!(info.heights, [1080, 720]);
        assert_eq!(info.duration, Some(42.0));
    }

    #[test]
    fn audio_only_and_playlists() {
        let audio = summarize(&json!({"title": "a", "ext": "mp3",
            "formats": [{"vcodec": "none", "acodec": "mp3"}]}))
        .unwrap();
        assert_eq!(audio.kind, Kind::Audio);

        let album = summarize(&json!({"title": "album", "_type": "playlist", "entries": [
            {"ext": "jpg", "url": "https://x/1.jpg"}, {"ext": "jpg", "url": "https://x/2.jpg"}]}))
        .unwrap();
        assert_eq!(album.count, 2);
        assert_eq!(album.kind, Kind::Image);
        assert!(summarize(&json!({"entries": []})).is_err());
    }
}
