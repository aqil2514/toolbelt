use ort::{environment::Environment, session::Session, value::Tensor};
use std::{path::Path, sync::LazyLock};

// ONNX Runtime hanya mengizinkan satu environment per proses.
static ENV: LazyLock<Result<Environment, String>> =
    LazyLock::new(|| ort::init().build().map_err(|e| e.to_string()));

/// Menjalankan MODNet. Hasilnya matte berukuran w x h, nilai 0.0 - 1.0.
pub fn infer(model: &Path, tensor: Vec<f32>, w: u32, h: u32) -> Result<Vec<f32>, String> {
    let error = |e: &dyn std::fmt::Display| format!("Gagal menjalankan model: {e}");

    // Model dimuat setiap kali dipanggil. Nanti bisa disimpan di State.
    let env = ENV.as_ref().map_err(|e| error(&e))?;
    let mut session = Session::builder(env)
        .map_err(|e| error(&e))?
        .commit_from_file(model)
        .map_err(|e| error(&e))?;

    let shape = [1, 3, h as usize, w as usize];
    let input = Tensor::from_array((shape, tensor)).map_err(|e| error(&e))?;
    let outputs = session.run(ort::inputs![input]).map_err(|e| error(&e))?;
    let (_, matte) = outputs[0]
        .try_extract_tensor::<f32>()
        .map_err(|e| error(&e))?;

    Ok(matte.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    // Butuh models/modnet.onnx (npm run setup).
    #[test]
    fn model_returns_matte_of_input_size() {
        let model = Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/models/modnet.onnx"));
        // Dua kali: foto kedua juga harus berhasil.
        for _ in 0..2 {
            let matte = infer(model, vec![0.0; 3 * 64 * 96], 96, 64).unwrap();
            assert_eq!(matte.len(), 96 * 64);
        }
    }
}
