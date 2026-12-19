//! Daftar model yang bisa diunduh. URL-nya dikunci ke revisi tertentu dan
//! isinya dicek dengan SHA-256.

pub enum Kind {
    /// Satu file model, disimpan dengan nama ini.
    File(&'static str),
    /// Arsip zip; isi folder `models/` di dalamnya disalin ke folder ini.
    Zip(&'static str),
}

pub struct Model {
    pub id: &'static str,
    pub kind: Kind,
    pub url: &'static str,
    pub size: u64,
    pub sha256: &'static str,
}

impl Model {
    /// Nama file atau folder di dalam folder models.
    pub fn name(&self) -> &'static str {
        match self.kind {
            Kind::File(name) | Kind::Zip(name) => name,
        }
    }
}

pub const WHISPER: Model = Model {
    id: "whisper",
    kind: Kind::File("ggml-small.bin"),
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small.bin",
    size: 487_601_967,
    sha256: "1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b",
};

pub const MODNET: Model = Model {
    id: "modnet",
    kind: Kind::File("modnet.onnx"),
    url: "https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model.onnx",
    size: 25_888_640,
    sha256: "07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9",
};

pub const ISNET: Model = Model {
    id: "isnet",
    kind: Kind::File("isnet-general-use.onnx"),
    url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx",
    size: 178_648_008,
    sha256: "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a",
};

pub const ISNET_ANIME: Model = Model {
    id: "isnet-anime",
    kind: Kind::File("isnet-anime.onnx"),
    url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-anime.onnx",
    size: 176_069_933,
    sha256: "f15622d853e8260172812b657053460e20806f04b9e05147d49af7bed31a6e99",
};

pub const REALESRGAN: Model = Model {
    id: "realesrgan",
    kind: Kind::Zip("realesrgan"),
    url: "https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-windows.zip",
    size: 45_474_481,
    sha256: "abc02804e17982a3be33675e4d471e91ea374e65b70167abc09e31acb412802d",
};

pub const ALL: [&Model; 5] = [&WHISPER, &MODNET, &ISNET, &ISNET_ANIME, &REALESRGAN];

pub fn find(id: &str) -> Result<&'static Model, String> {
    ALL.into_iter()
        .find(|m| m.id == id)
        .ok_or_else(|| format!("Model tidak dikenal: {id}"))
}
