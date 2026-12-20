# toolbelt

Aplikasi desktop berisi kumpulan alat bantu, dibuat dengan Tauri, React, dan TypeScript.

## Fitur

### Upscaler gambar

Memperbesar gambar memakai [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN). Hapus latar (ganti warna atau transparan) untuk foto orang memakai [MODNet](https://github.com/ZHKKKe/MODNet), objek umum memakai [ISNet](https://github.com/xuebinqin/DIS), karakter anime memakai ISNet-anime, atau latar polos berdasarkan warna.

- Pilihan model untuk foto, ilustrasi, dan anime
- Progress bar dan tombol batal
- Format masukan: JPG, PNG, WebP

### Pas Foto

Memotong foto, mengganti warna latar, lalu menyusun ukuran 2×3, 3×4, 4×6 cm, atau ukuran bebas (lebar dan tinggi diketik sendiri, 1–20 cm) di kertas 4R atau A4 sebagai JPG 300 DPI. Cetak pada skala 100%.

### Transkrip

Mengubah rekaman audio atau video menjadi teks memakai [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (model small, berjalan di CPU). Hasilnya bisa disalin atau disimpan sebagai `.txt` dan `.srt`. Modelnya berukuran ±490 MB.

## Kebutuhan

- [Node.js](https://nodejs.org/) 20.19+ atau 22.12+
- [Rust](https://rustup.rs/) 1.85+
- [Prasyarat Tauri](https://tauri.app/start/prerequisites/) sesuai sistem operasi
- GPU yang mendukung Vulkan
- Windows 64-bit dan PowerShell 7 (`pwsh`)

Program Real-ESRGAN dan whisper.cpp **tidak disimpan** di repo ini. Unduh sekali dengan `npm run setup`; installer yang dihasilkan sudah menyertakannya.

Lokasi penyimpanannya bisa diganti di halaman Pengaturan.

**Model tidak ikut di installer.** Aplikasi mengunduhnya saat pertama dibutuhkan ke `%LOCALAPPDATA%\com.sadik.toolbelt\models`: upscale ±45 MB, foto orang ±26 MB, objek umum ±180 MB, anime ±180 MB, transkrip ±490 MB. Lisensinya ada di `src-tauri/licenses/`.

## Menjalankan

```powershell
npm install
npm run setup
npm run tauri dev
```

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

## CI dan rilis

GitHub Actions menjalankan build frontend dan test Rust (tanpa `test_input`) di setiap push ke `main` dan pull request.

Untuk membuat installer, samakan `version` di `src-tauri/tauri.conf.json` dengan nama tag, lalu push tag-nya:

```powershell
git tag v0.1.0
git push origin v0.1.0
```

Hasilnya berupa draf di halaman Releases, yang diterbitkan manual setelah dicoba.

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
