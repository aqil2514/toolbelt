import { AudioLinesIcon, EraserIcon, ImageUpscaleIcon } from "lucide-react";

/** Daftar tool untuk halaman beranda, breadcrumb, dan sidebar. */
export const TOOLS = [
  {
    path: "/upscaler",
    label: "Upscaler",
    icon: ImageUpscaleIcon,
    description: "Perbesar gambar hingga 4x dengan Real-ESRGAN.",
  },
  {
    path: "/remove-background",
    label: "Hapus Latar",
    icon: EraserIcon,
    description: "Hapus atau ganti warna latar foto.",
  },
  {
    path: "/transcribe",
    label: "Transkrip",
    icon: AudioLinesIcon,
    description: "Ubah rekaman suara menjadi teks dengan Whisper.",
  },
];
