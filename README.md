# toolbelt

Aplikasi desktop berisi kumpulan alat bantu, dibuat dengan Tauri, React, dan TypeScript.

## Fitur

### Upscaler gambar

Memperbesar gambar memakai [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN).

- Pilihan model untuk foto, ilustrasi, dan anime
- Progress bar dan tombol batal
- Format masukan: JPG, PNG, WebP

## Kebutuhan

- [Node.js](https://nodejs.org/) 20.19+ atau 22.12+
- [Rust](https://rustup.rs/) 1.85+
- [Prasyarat Tauri](https://tauri.app/start/prerequisites/) sesuai sistem operasi
- `realesrgan-ncnn-vulkan` dan GPU yang mendukung Vulkan

Real-ESRGAN **tidak disertakan** di repo ini. Unduh versi `ncnn-vulkan` dari [halaman rilis](https://github.com/xinntao/Real-ESRGAN/releases), lalu ekstrak. Biarkan folder `models` berada di samping file `.exe`.

## Menjalankan

```powershell
npm install
npm run tauri dev
```

Di aplikasi, klik **Lokasi Real-ESRGAN** dan pilih `realesrgan-ncnn-vulkan.exe`. Lokasinya disimpan, jadi cukup dipilih sekali.

Untuk membuat installer:

```powershell
npm run tauri build
```

## Testing

Test upscale menjalankan Real-ESRGAN sungguhan. Buat file `src-tauri/.cargo/config.toml`:

```toml
[env]
REALESRGAN_EXE = 'C:\path\ke\realesrgan-ncnn-vulkan.exe'
```

Lalu jalankan dari folder `src-tauri`:

```powershell
cargo test
```

## Struktur

```
src/
  components/        komponen yang dipakai lintas alat
  components/ui/     komponen shadcn/ui
  tools/             satu folder per alat (tampilan dan logika)
src-tauri/
  src/tools/         command Rust per alat
  tests/             gambar untuk testing
```

## Teknologi

Tauri 2, React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui.

## IDE

[VS Code](https://code.visualstudio.com/) dengan extension yang direkomendasikan di `.vscode/extensions.json`.
