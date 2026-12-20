import { convertFileSrc } from "@tauri-apps/api/core";
import { DPI, type Sheet } from "./layout";

/**
 * Rasio bingkai potong: lebar ÷ tinggi ukuran yang paling lebar di antara
 * yang dipakai (3×4 bila belum ada). Ukuran yang lebih ramping diambil dari
 * bagian tengah potongan.
 */
export function frameRatio(sizes: { width: number; height: number }[]) {
  return sizes.length === 0
    ? 3 / 4
    : Math.max(...sizes.map((s) => s.width / s.height));
}

/** Potongan dibatasi 2x tinggi cetak terbesar; lebih dari itu tak terlihat. */
const MAX_CROP_SCALE = 2;
const MIN_MAX_CROP_HEIGHT = 1418;

export type Crop = {
  /** 1 = potongan terbesar yang muat. */
  zoom: number;
  /** Titik tengah potongan, 0..1 terhadap lebar dan tinggi gambar. */
  x: number;
  y: number;
};

export type Size = { width: number; height: number };

/** Kotak potongan dalam piksel gambar asli, selalu di dalam gambar. */
export function cropRect(image: Size, crop: Crop, ratio: number) {
  const width = Math.min(image.width, image.height * ratio) / crop.zoom;
  const height = width / ratio;
  const clamp = (value: number, max: number) =>
    Math.min(Math.max(value, 0), max);
  return {
    x: clamp(crop.x * image.width - width / 2, image.width - width),
    y: clamp(crop.y * image.height - height / 2, image.height - height),
    width,
    height,
  };
}

/** Dibaca lewat fetch supaya canvas tidak dianggap "tercemar" lintas asal. */
async function loadBitmap(path: string) {
  const response = await fetch(convertFileSrc(path));
  if (!response.ok) throw new Error("Gambar tidak bisa dibaca.");
  return createImageBitmap(await response.blob());
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

async function toBytes(canvas: HTMLCanvasElement, type: string) {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, 0.95),
  );
  if (!blob) throw new Error("Gagal membuat gambar.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** Memotong foto menjadi PNG; `printHeight` = tinggi cetak terbesar (px). */
export async function cropImage(
  path: string,
  crop: Crop,
  ratio: number,
  printHeight: number,
) {
  const bitmap = await loadBitmap(path);
  const rect = cropRect(bitmap, crop, ratio);
  const limit = Math.max(MIN_MAX_CROP_HEIGHT, printHeight * MAX_CROP_SCALE);
  const height = Math.round(Math.min(rect.height, limit));
  const width = Math.round(height * ratio);

  const { canvas, context } = canvasOf(width, height);
  // Latar putih untuk foto yang punya bagian transparan.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(
    bitmap,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    width,
    height,
  );
  return toBytes(canvas, "image/png");
}

/** Canvas tidak menyimpan DPI; tulis ke header JFIF supaya ukuran cetak pas. */
function setDpi(jpeg: Uint8Array) {
  const isJfif = jpeg[2] === 0xff && jpeg[3] === 0xe0;
  if (isJfif) {
    jpeg[13] = 1; // satuan: titik per inci
    jpeg.set([DPI >> 8, DPI & 0xff, DPI >> 8, DPI & 0xff], 14);
  }
  return jpeg;
}

/** Menggambar tiap lembar sebagai JPEG 300 DPI dengan garis potong. */
export async function renderSheets(photo: string, sheets: Sheet[]) {
  const bitmap = await loadBitmap(photo);
  const results: Uint8Array[] = [];

  for (const sheet of sheets) {
    const { canvas, context } = canvasOf(sheet.width, sheet.height);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, sheet.width, sheet.height);
    context.strokeStyle = "#999";
    context.lineWidth = 2;

    for (const item of sheet.items) {
      // Ukuran yang lebih ramping dari bingkai diambil dari bagian tengah.
      const ratio = item.width / item.height;
      const width = Math.min(bitmap.width, bitmap.height * ratio);
      const height = width / ratio;
      context.drawImage(
        bitmap,
        (bitmap.width - width) / 2,
        (bitmap.height - height) / 2,
        width,
        height,
        item.x,
        item.y,
        item.width,
        item.height,
      );
      context.strokeRect(
        item.x - 1,
        item.y - 1,
        item.width + 2,
        item.height + 2,
      );
    }

    results.push(setDpi(await toBytes(canvas, "image/jpeg")));
  }

  return results;
}
