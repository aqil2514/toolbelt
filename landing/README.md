# Landing page Toolbelt

Halaman statis untuk memperkenalkan Toolbelt dan mengarahkan ke installer di GitHub Releases. Tidak ada langkah build: cukup `index.html`, `styles.css`, folder `assets/`, dan `fonts/`.

Folder ini terpisah dari aplikasi. Vite hanya membaca `index.html` dan `src/` di root, dan `tsconfig.json` hanya mencakup `src`, jadi build Tauri tidak terpengaruh.

## Melihat di komputer

Buka `landing/index.html` langsung di browser, atau jalankan server kecil dari folder ini:

```powershell
npx serve landing
```

## Saat ada rilis baru

Ganti versi, nama file installer, dan ukurannya di `index.html` (cari `v0.3.3`, `Toolbelt_0.3.3_x64-setup.exe`, dan `11,8 MB`). Tombol unduh menautkan langsung ke file installer di rilis itu.

## Deploy

Di Vercel, buat project dari repo ini dengan Root Directory `landing` dan Framework Preset "Other". Tidak perlu build command.

## Isi

- `assets/icon.svg`: salinan `public/icon.svg`.
- `assets/*.webp`: gambar contoh (ilustrasi, bukan hasil aplikasi sungguhan) untuk kartu alat.
- `assets/demo-ktp.mp4` dan `.webp`: rekaman cetak KTP yang sudah dipotong dan diberi keterangan, beserta gambar sampulnya.
- `fonts/`: Geist dan Geist Mono, lisensi SIL Open Font License (`fonts/OFL.txt`).
- Ikon di `index.html` diambil dari [Lucide](https://lucide.dev) (lisensi ISC), sama seperti di aplikasi.
- Layar Beranda di bagian atas digambar ulang dengan HTML dan CSS, bukan screenshot.
