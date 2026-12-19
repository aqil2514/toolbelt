import {
  AudioLinesIcon,
  EraserIcon,
  IdCardIcon,
  ImageUpscaleIcon,
  SettingsIcon,
} from "lucide-react";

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
  {
    path: "/pas-foto",
    label: "Pas Foto",
    icon: IdCardIcon,
    description: "Susun foto 2×3, 3×4, dan 4×6 siap cetak.",
  },
];

export const SETTINGS = {
  path: "/settings",
  label: "Pengaturan",
  icon: SettingsIcon,
};
