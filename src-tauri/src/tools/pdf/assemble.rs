//! Menyusun PDF baru dari halaman-halaman PDF lain. Dipakai oleh gabung dan
//! pisah: bedanya hanya halaman mana yang diambil.

use lopdf::{Dictionary, Document, Object, ObjectId, dictionary, text_string};
use std::collections::BTreeSet;
use std::path::Path;

/// Atribut halaman yang boleh diwarisi dari induknya. Harus disalin ke halaman
/// sebelum halaman itu dipindah ke induk baru.
const INHERITED: [&[u8]; 4] = [b"Resources", b"MediaBox", b"CropBox", b"Rotate"];

/// Operator yang benar-benar menggambar sesuatu di halaman.
const PAINT: [&str; 17] = [
    "Tj", "TJ", "'", "\"", "Do", "S", "s", "f", "F", "f*", "B", "B*", "b", "b*", "sh", "BI", "EI",
];

pub struct Part {
    pub document: Document,
    /// Nomor halaman yang diambil, mulai dari 1. Kosong berarti semuanya.
    pub pages: Vec<u32>,
    /// Judul penanda untuk bagian ini; `None` bila tanpa penanda.
    pub title: Option<String>,
}

pub fn load(path: &Path) -> Result<Document, String> {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let document = Document::load(path).map_err(|e| format!("Gagal membaca {name}: {e}"))?;
    // PDF yang hanya dibatasi izinnya sudah didekripsi saat dimuat. Yang masih
    // terenkripsi di sini berarti memerlukan kata sandi.
    if document.is_encrypted() {
        return Err(format!("{name} terkunci kata sandi, belum didukung."));
    }
    Ok(document)
}

pub fn assemble(parts: Vec<Part>, skip_blank: bool) -> Result<Document, String> {
    let mut merged = Document::with_version("1.5");
    let pages_id: ObjectId = (1, 0);
    let mut next_id = 2;
    let mut kids = Vec::new();
    let mut marks = Vec::new();

    for part in parts {
        let mut document = part.document;
        document.renumber_objects_with(next_id);
        next_id = document.max_id + 1;

        let all = document.get_pages();
        let wanted: BTreeSet<u32> = part.pages.into_iter().collect();
        if let Some(number) = wanted.iter().find(|n| !all.contains_key(n)) {
            return Err(format!("Halaman {number} tidak ada."));
        }

        let chosen: Vec<ObjectId> = all
            .iter()
            .filter(|(number, _)| wanted.is_empty() || wanted.contains(number))
            .map(|(_, &id)| id)
            .filter(|&id| !(skip_blank && is_blank(&document, id)))
            .collect();

        // Atribut warisan diambil dulu, selagi pohon halamannya masih utuh.
        for &id in &chosen {
            let inherited = inherited_attributes(&document, id);
            let page = document.get_dictionary_mut(id).map_err(|e| e.to_string())?;
            for (key, value) in inherited {
                page.set(key, value);
            }
            page.set("Parent", pages_id);
        }

        // Halaman yang tidak diambil dikosongkan, supaya tautan yang menunjuk ke
        // sana tidak ikut membawa isinya ke berkas hasil.
        let kept: BTreeSet<ObjectId> = chosen.iter().copied().collect();
        for &id in all.values() {
            if !kept.contains(&id) {
                document.objects.insert(id, Object::Null);
            }
        }

        if let (Some(title), Some(&first)) = (part.title, chosen.first()) {
            marks.push((title, first));
        }
        kids.extend(chosen);
        merged.objects.extend(document.objects);
    }

    if kids.is_empty() {
        return Err("Tidak ada halaman yang bisa disimpan.".into());
    }

    merged.max_id = next_id - 1;
    merged.objects.insert(
        pages_id,
        Object::Dictionary(dictionary! {
            "Type" => "Pages",
            "Count" => kids.len() as i64,
            "Kids" => kids.into_iter().map(Object::Reference).collect::<Vec<_>>(),
        }),
    );

    let mut catalog = dictionary! { "Type" => "Catalog", "Pages" => pages_id };
    if !marks.is_empty() {
        catalog.set("Outlines", outlines(&mut merged, marks));
    }
    let catalog_id = merged.add_object(catalog);
    merged.trailer.set("Root", catalog_id);

    merged.prune_objects();
    merged.renumber_objects();
    merged.compress();
    Ok(merged)
}

fn inherited_attributes(document: &Document, page: ObjectId) -> Vec<(&'static [u8], Object)> {
    let mut found = Vec::new();
    for key in INHERITED {
        let mut current = document.get_dictionary(page).ok();
        // Dibatasi supaya pohon halaman yang rusak (melingkar) tidak macet.
        for _ in 0..64 {
            let Some(node) = current else { break };
            if let Ok(value) = node.get(key) {
                found.push((key, value.clone()));
                break;
            }
            current = node
                .get(b"Parent")
                .and_then(Object::as_reference)
                .and_then(|id| document.get_dictionary(id))
                .ok();
        }
    }
    found
}

/// Halaman tanpa teks, gambar, garis, maupun anotasi. Halaman hasil pindai yang
/// tampak putih tetap dianggap berisi, karena isinya gambar.
fn is_blank(document: &Document, page: ObjectId) -> bool {
    if document
        .get_page_annotations(page)
        .is_ok_and(|annotations| !annotations.is_empty())
    {
        return false;
    }
    // Isi yang tidak bisa dibaca dianggap ada, supaya tidak ada yang hilang.
    let unreadable = document.get_page_contents(page).into_iter().any(|id| {
        document
            .get_object(id)
            .and_then(Object::as_stream)
            .is_ok_and(|s| s.dict.has(b"Filter") && s.decompressed_content().is_err())
    });
    if unreadable {
        return false;
    }
    document
        .get_and_decode_page_content(page)
        .is_ok_and(|content| {
            content
                .operations
                .iter()
                .all(|operation| !PAINT.contains(&operation.operator.as_str()))
        })
}

/// Daftar penanda satu tingkat: satu untuk tiap bagian.
fn outlines(document: &mut Document, marks: Vec<(String, ObjectId)>) -> ObjectId {
    let root = document.new_object_id();
    let ids: Vec<ObjectId> = marks.iter().map(|_| document.new_object_id()).collect();

    for (i, (title, page)) in marks.into_iter().enumerate() {
        let mut item: Dictionary = dictionary! {
            "Title" => text_string(&title),
            "Parent" => root,
            "Dest" => vec![Object::Reference(page), "Fit".into()],
        };
        if i > 0 {
            item.set("Prev", ids[i - 1]);
        }
        if let Some(&next) = ids.get(i + 1) {
            item.set("Next", next);
        }
        document.objects.insert(ids[i], Object::Dictionary(item));
    }

    document.objects.insert(
        root,
        Object::Dictionary(dictionary! {
            "Type" => "Outlines",
            "First" => ids[0],
            "Last" => ids[ids.len() - 1],
            "Count" => ids.len() as i64,
        }),
    );
    root
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;
    use lopdf::Stream;

    /// PDF kecil untuk test. Teks kosong berarti halaman kosong. `MediaBox` dan
    /// `Resources` sengaja ditaruh di induk, untuk menguji pewarisan.
    pub fn sample(texts: &[&str]) -> Document {
        let mut document = Document::with_version("1.5");
        let pages = document.new_object_id();
        let kids: Vec<Object> = texts
            .iter()
            .map(|text| {
                let content = if text.is_empty() {
                    String::new()
                } else {
                    format!("BT /F1 12 Tf 10 10 Td ({text}) Tj ET")
                };
                let content =
                    document.add_object(Stream::new(dictionary! {}, content.into_bytes()));
                document
                    .add_object(dictionary! {
                        "Type" => "Page",
                        "Parent" => pages,
                        "Contents" => content,
                    })
                    .into()
            })
            .collect();
        document.objects.insert(
            pages,
            Object::Dictionary(dictionary! {
                "Type" => "Pages",
                "Count" => kids.len() as i64,
                "Kids" => kids,
                "Resources" => dictionary! {},
                "MediaBox" => vec![0.into(), 0.into(), 595.into(), 842.into()],
            }),
        );
        let catalog = document.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages });
        document.trailer.set("Root", catalog);
        document
    }

    fn part(texts: &[&str], pages: &[u32], title: Option<&str>) -> Part {
        Part {
            document: sample(texts),
            pages: pages.to_vec(),
            title: title.map(String::from),
        }
    }

    /// Menyimpan lalu membaca ulang, seperti yang terjadi di berkas sungguhan.
    fn reload(mut document: Document) -> Document {
        let mut bytes = Vec::new();
        document.save_to(&mut bytes).unwrap();
        Document::load_mem(&bytes).unwrap()
    }

    fn texts(document: &Document) -> Vec<String> {
        document
            .get_pages()
            .values()
            .map(|&id| {
                let content = document.get_and_decode_page_content(id).unwrap();
                content
                    .operations
                    .iter()
                    .filter(|o| o.operator == "Tj")
                    .map(|o| String::from_utf8_lossy(o.operands[0].as_str().unwrap()).into_owned())
                    .collect()
            })
            .collect()
    }

    #[test]
    fn merges_in_order_with_bookmarks() {
        let merged = assemble(
            vec![
                part(&["a1", "a2"], &[], Some("Satu")),
                part(&["b1"], &[], Some("Dua")),
            ],
            false,
        )
        .unwrap();
        let merged = reload(merged);

        assert_eq!(texts(&merged), ["a1", "a2", "b1"]);
        for &id in merged.get_pages().values() {
            let page = merged.get_dictionary(id).unwrap();
            assert!(page.has(b"MediaBox") && page.has(b"Resources"));
        }
        assert!(merged.catalog().unwrap().has(b"Outlines"));
    }

    #[test]
    fn takes_only_the_chosen_pages() {
        let result = assemble(vec![part(&["1", "2", "3", "4"], &[4, 2], None)], false).unwrap();
        assert_eq!(texts(&reload(result)), ["2", "4"]);
    }

    #[test]
    fn skips_blank_pages_only_when_asked() {
        let kept = assemble(vec![part(&["a", "", "b"], &[], None)], false).unwrap();
        assert_eq!(kept.get_pages().len(), 3);

        let skipped = assemble(vec![part(&["a", "", "b"], &[], None)], true).unwrap();
        assert_eq!(texts(&reload(skipped)), ["a", "b"]);
    }

    #[test]
    fn rejects_missing_pages_and_empty_results() {
        assert!(assemble(vec![part(&["a"], &[2], None)], false).is_err());
        assert!(assemble(vec![part(&[""], &[], None)], true).is_err());
    }
}
