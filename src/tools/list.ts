import {
  AudioLinesIcon,
  DownloadIcon,
  EraserIcon,
  FileTextIcon,
  IdCardIcon,
  ImageUpscaleIcon,
  SettingsIcon,
} from "lucide-react";
import type { ModelId } from "@/components/use-model";

/** Id langkah di Rust (`queue::Tool`) untuk tool yang bisa dirangkai. */
export type StepId = "upscaler" | "hapus-latar" | "transkrip";

export type Tool = {
  path: string;
  label: string;
  icon: typeof SettingsIcon;
  description: string;
  /** Jenis masukan: berkas gambar, rekaman (audio atau video), link, atau PDF. */
  accepts: "image" | "audio" | "link" | "pdf";
  /** Jenis hasil. */
  produces: "image" | "text" | "sheet" | "media" | "pdf";
  /**
   * Bisa jadi langkah di atas proses lain (mis. setelah Unduh Media): jalan
   * tanpa masukan manual, menerima satu berkas plus pengaturan, dan
   * menghasilkan berkas. Isinya id langkah di Rust; `null` bila tidak bisa.
   */
  composable: StepId | null;
  /** Model yang dipakai; kosong selama belum satu pun diunduh. */
  models: ModelId[];
};

/** Daftar tool untuk halaman beranda, judul tab, dan sidebar. */
export const TOOLS: Tool[] = [
  {
    path: "/upscaler",
    label: "Upscaler",
    icon: ImageUpscaleIcon,
    description: "Perbesar gambar sampai 4x",
    accepts: "image",
    produces: "image",
    composable: "upscaler",
    models: ["realesrgan"],
  },
  {
    path: "/remove-background",
    label: "Hapus Latar",
    icon: EraserIcon,
    description: "Buang atau ganti warna latar",
    accepts: "image",
    produces: "image",
    composable: "hapus-latar",
    models: ["modnet", "isnet", "isnet-anime"],
  },
  {
    path: "/pas-foto",
    label: "Pas Foto",
    icon: IdCardIcon,
    description: "Susun 2×3, 3×4, 4×6, ukuran bebas, atau KTP",
    accepts: "image",
    produces: "sheet",
    // Perlu dipotong manual, jadi tidak bisa jadi langkah otomatis.
    composable: null,
    // Hanya perlu model bila latarnya diganti.
    models: ["modnet"],
  },
  {
    path: "/transcribe",
    label: "Transkrip",
    icon: AudioLinesIcon,
    description: "Rekaman menjadi teks atau subtitle",
    accepts: "audio",
    produces: "text",
    composable: "transkrip",
    models: ["whisper"],
  },
  {
    path: "/unduh-media",
    label: "Unduh Media",
    icon: DownloadIcon,
    description: "Ambil gambar, video, atau suara dari link",
    accepts: "link",
    produces: "media",
    composable: null,
    // yt-dlp dan ffmpeg dipasang terpisah, lihat use-downloader.
    models: [],
  },
  {
    path: "/pdf",
    label: "PDF",
    icon: FileTextIcon,
    description: "Gabung, pisah, dan buat PDF dari gambar",
    accepts: "pdf",
    produces: "pdf",
    composable: null,
    models: [],
  },
];

/** Tool yang bisa jadi langkah untuk jenis berkas ini, sesuai urutan daftar. */
export const composableFor = (accepts: Tool["accepts"]) =>
  TOOLS.filter((t) => t.accepts === accepts && t.composable !== null);

export const SETTINGS = {
  path: "/settings",
  label: "Pengaturan",
  icon: SettingsIcon,
};
