import type { StepId } from "@/tools/list";

/** Ringkasan `yt-dlp -J` dari Rust (`media::info::Info`). */
export type Info = {
  title: string;
  site: string;
  thumbnail: string | null;
  duration: number | null;
  kind: "image" | "video" | "audio";
  count: number;
  extension: string | null;
  heights: number[];
  fromThumbnail: boolean;
};

export type Browser = "firefox" | "chrome" | "edge" | "brave";

export type DownloadMode = "video" | "audio" | "original" | "thumbnail";

export type DownloadSettings = {
  mode: DownloadMode;
  /** Tinggi video maksimal; null = terbaik. */
  quality: number | null;
  browser: Browser | null;
};

/** Bentuknya sama dengan pengaturan antrean tiap alat di Rust. */
export type StepSettings = {
  upscaler: { model: string; skala: number };
  "hapus-latar": {
    warna: [number, number, number] | null;
    mode: string;
    toleransi: number;
  };
  transkrip: { bahasa: string; format: "txt" | "srt" | "both" };
};

export type StepResult = {
  files: string[];
  text?: string | null;
  note?: string | null;
};

export type Status = "idle" | "queued" | "running" | "done" | "failed";

export type LinkItem = {
  id: string;
  url: string;
  info: Info | null;
  checking: boolean;
  infoError: string;
  download: DownloadSettings;
  /** Langkah yang dicentang, sesuai urutan daftar alat. */
  steps: StepId[];
  /** Pengaturan semua langkah, termasuk yang belum dicentang. */
  settings: StepSettings;
  /** Warna latar Hapus Latar seperti di tampilan alatnya ("#rrggbb" atau "transparent"). */
  background: string;
  status: Status;
  /** Langkah yang sedang berjalan: 0 = unduhan. */
  current: number | null;
  progress: number;
  /** Hasil per langkah: indeks 0 = unduhan. */
  results: (StepResult | undefined)[];
  error: string;
  errorStep: number | null;
};

/** Event dari Rust (`media::pipeline::Event`). */
export type RunEvent =
  | { kind: "started"; link: string; step: number }
  | { kind: "progress"; link: string; percent: number }
  | {
      kind: "done";
      link: string;
      step: number;
      files: string[];
      text: string | null;
      note: string | null;
    }
  | { kind: "failed"; link: string; step: number; message: string };
