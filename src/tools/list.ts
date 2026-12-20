import {
  AudioLinesIcon,
  EraserIcon,
  IdCardIcon,
  ImageUpscaleIcon,
  SettingsIcon,
} from "lucide-react";
import type { ModelId } from "@/components/use-model";

/** Daftar tool untuk halaman beranda, judul tab, dan sidebar. */
export const TOOLS: {
  path: string;
  label: string;
  icon: typeof SettingsIcon;
  description: string;
  /** Jenis berkas yang dibuka. */
  accepts: "image" | "audio";
  /** Model yang dipakai; kosong selama belum satu pun diunduh. */
  models: ModelId[];
}[] = [
  {
    path: "/upscaler",
    label: "Upscaler",
    icon: ImageUpscaleIcon,
    description: "Perbesar gambar sampai 4x",
    accepts: "image",
    models: ["realesrgan"],
  },
  {
    path: "/remove-background",
    label: "Hapus Latar",
    icon: EraserIcon,
    description: "Buang atau ganti warna latar",
    accepts: "image",
    models: ["modnet", "isnet", "isnet-anime"],
  },
  {
    path: "/pas-foto",
    label: "Pas Foto",
    icon: IdCardIcon,
    description: "Susun 2×3, 3×4, 4×6, atau ukuran bebas",
    accepts: "image",
    // Hanya perlu model bila latarnya diganti.
    models: ["modnet"],
  },
  {
    path: "/transcribe",
    label: "Transkrip",
    icon: AudioLinesIcon,
    description: "Rekaman menjadi teks atau subtitle",
    accepts: "audio",
    models: ["whisper"],
  },
];

export const SETTINGS = {
  path: "/settings",
  label: "Pengaturan",
  icon: SettingsIcon,
};
