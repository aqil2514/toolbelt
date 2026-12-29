# toolbelt

Aplikasi desktop berisi kumpulan alat bantu, dibuat dengan Tauri, React, dan TypeScript.

## Fitur

- **Beranda** menampilkan daftar alat beserta status modelnya. Seret gambar atau PDF ke sana untuk memilih alat, atau seret rekaman untuk langsung ke Transkrip.
- **Tab** di bilah judul, seperti File Explorer. Alat yang sama bisa dibuka lebih dari sekali (Ctrl+T, Ctrl+W, Ctrl+Tab).
- **Pengaturan** untuk mengganti lokasi model dan menghapus model yang tidak dipakai.
- **Pembaruan otomatis**: ada pemberitahuan saat versi baru terbit, dan baru diunduh setelah Anda menekan Perbarui.
- Semua diproses di komputer sendiri; berkas tidak diunggah. Internet hanya dipakai untuk mengunduh model, mengecek pembaruan, serta untuk Unduh Media.

### Upscaler gambar

Memperbesar gambar memakai [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN).

- Model untuk foto dan ilustrasi (4x), serta anime cepat (2x, 3x, 4x)
- Perbandingan sebelum dan sesudah, progress bar, dan tombol batal
- Masukan JPG, PNG, atau WebP: pilih berkas, seret, atau tempel dengan Ctrl+V

### Hapus Latar

Menghapus latar atau menggantinya dengan warna lain. Foto orang memakai [MODNet](https://github.com/ZHKKKe/MODNet), objek umum memakai [ISNet](https://github.com/xuebinqin/DIS), karakter anime memakai ISNet-anime, dan latar polos dihitung dari warnanya tanpa model.

### Pas Foto

Memotong foto, mengganti warna latar, lalu menyusun ukuran 2×3, 3×4, 4×6 cm, atau ukuran bebas (lebar dan tinggi diketik sendiri, 1–20 cm) di kertas 4R atau A4 sebagai JPG 300 DPI. Cetak pada skala 100%. Pilihan KTP menyusun 10 kartu ukuran asli (8,56 × 5,4 cm) di A4, di tengah halaman.

### Transkrip

Mengubah rekaman audio atau video menjadi teks memakai [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (model small, berjalan di CPU). Hasilnya bisa disalin atau disimpan sebagai `.txt` dan `.srt`. Modelnya berukuran ±490 MB.

### Unduh Media

Mengambil gambar, video, atau suara dari link (Pinterest, TikTok, Instagram, dan situs lain yang didukung [yt-dlp](https://github.com/yt-dlp/yt-dlp)), lalu bila dipilih langsung meneruskannya ke alat lain dalam satu proses: unduh, langkah yang dicentang berurutan, lalu hasil akhir disimpan ke folder tujuan.

- Tempel satu atau beberapa link; tiap link diperiksa dulu (judul, jenis, kualitas).
- Langkah yang ditawarkan mengikuti jenis berkasnya: gambar ke Upscaler dan Hapus Latar, video atau suara ke Transkrip. Daftarnya diambil dari penanda `composable` di `src/tools/list.ts`; Pas Foto tidak bisa dirangkai karena perlu dipotong manual.
- Tab per langkah menampilkan pratinjau hasil tiap tahap (geser-banding untuk gambar, isi transkrip untuk rekaman).
- Pilihan video atau suara saja, kualitas maksimal, dan cookie dari browser (hanya bila dipilih).

yt-dlp (±24 MB) dan ffmpeg build LGPL (±81 MB) **tidak ikut installer**. Keduanya diunduh saat pertama dipakai dari rilis resminya di GitHub, dicek SHA-256-nya, lalu disimpan di `%APPDATA%\com.sadik.toolbelt\pengunduh`. Situs sering berubah, jadi ada tombol **Perbarui yt-dlp** di Pengaturan. Pakai untuk konten sendiri atau yang memang boleh diunduh; konten yang dilindungi DRM tidak didukung.

### PDF

Tiga fungsi dalam satu alat, semuanya diproses di komputer sendiri. Berkas asal tidak diubah, dan berkas yang sudah ada tidak ditimpa (hasilnya diberi nomor, misalnya `laporan (2).pdf`).

- **Gabung** beberapa PDF dengan urutan yang bisa diatur, dengan pilihan penanda per berkas dan melewati halaman kosong (tanpa isi sama sekali; hasil pindai yang tampak putih tetap ikut).
- **Pisah**: pilih halaman lewat pratinjau atau tulisan seperti `1-3, 7`, lalu jadikan satu berkas, satu berkas per halaman, atau per sekian halaman.
- **Gambar ke PDF**: JPG, PNG, atau WebP, satu gambar per halaman, dengan pilihan kertas, arah, margin, dan hemat ukuran.

PDF yang memerlukan kata sandi belum didukung. Penanda bawaan dan isian formulir interaktif dari berkas asal tidak ikut terbawa. PDF diolah dengan [lopdf](https://github.com/J-F-Liu/lopdf) di sisi Rust, dan pratinjaunya memakai [PDF.js](https://github.com/mozilla/pdf.js).

### Banyak berkas

Upscaler, Hapus Latar, dan Transkrip punya pilihan **Banyak berkas**: seret beberapa berkas atau satu folder, pilih pengaturan sekali, lalu semua dikerjakan satu per satu. Hasilnya langsung ditulis ke folder tujuan dengan nama asli ditambah akhiran (misalnya `foto_4x.png`); berkas yang gagal tidak menghentikan antrean.

Antreannya dipegang di sisi Rust (`src-tauri/src/tools/queue/`), jadi tetap berjalan walau tab ditutup, dan disimpan di `%APPDATA%\com.sadik.toolbelt\antrean\<alat>.json`. Saat aplikasi dibuka lagi, berkas yang tadinya sedang diproses kembali menunggu dan antrean bisa dilanjutkan. Untuk Transkrip, rekaman diubah ke WAV saat ditambahkan dan disimpan di folder `antrean\audio` sampai selesai.

## Kebutuhan

- [Node.js](https://nodejs.org/) 20.19+ atau 22.12+
- [Rust](https://rustup.rs/) 1.88+
- [Prasyarat Tauri](https://tauri.app/start/prerequisites/) sesuai sistem operasi
- GPU yang mendukung Vulkan (untuk Upscaler)
- Windows 64-bit dan PowerShell 7 (`pwsh`)

Program Real-ESRGAN dan whisper.cpp **tidak disimpan** di repo ini. Unduh sekali dengan `npm run setup`; installer yang dihasilkan sudah menyertakannya.

**Model tidak ikut di installer.** Aplikasi mengunduhnya saat pertama dibutuhkan: upscale ±45 MB, foto orang ±26 MB, objek umum ±180 MB, anime ±180 MB, transkrip ±490 MB. Bawaannya disimpan di `%LOCALAPPDATA%\com.sadik.toolbelt\models`, dan lokasinya bisa diganti di halaman Pengaturan. Lisensinya, juga untuk yt-dlp dan FFmpeg, ada di `src-tauri/licenses/`.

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
git tag v0.3.3
git push origin v0.3.3
```

Hasilnya berupa draf di halaman Releases, yang diterbitkan manual setelah dicoba.

### Kunci pembaruan

Installer rilis ditandatangani supaya aplikasi hanya memasang pembaruan yang asli. Buat kuncinya sekali saja:

```powershell
npm run tauri signer generate -- -w "$HOME\.tauri\toolbelt.key"
```

- Isi file `toolbelt.key.pub` ditaruh di `plugins.updater.pubkey` pada `src-tauri/tauri.conf.json`.
- Isi file `toolbelt.key` dan kata sandinya disimpan sebagai secret `TAURI_SIGNING_PRIVATE_KEY` dan `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` di GitHub.
- Simpan cadangannya. Kalau kunci hilang, aplikasi yang sudah terpasang tidak bisa diperbarui lagi.

Pembaruan baru terdeteksi setelah draf rilisnya diterbitkan.

## Struktur

```
src/
  components/        komponen yang dipakai lintas alat
  components/ui/     komponen shadcn/ui
  pages/             Beranda dan Pengaturan
  tabs/              tab dan tombol jendela di bilah judul
  tools/             satu folder per alat (tampilan dan logika)
  lib/               fungsi bantu
src-tauri/
  src/tools/         command Rust per alat
  tests/             gambar untuk testing
landing/             halaman promosi statis
scripts/             pengunduh Real-ESRGAN dan whisper.cpp
.github/workflows/   CI dan rilis
```

## Teknologi

Tauri 2, React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui.

## IDE

[VS Code](https://code.visualstudio.com/) dengan extension yang direkomendasikan di `.vscode/extensions.json`.
