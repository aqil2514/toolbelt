/** Perhitungan ukuran dan susunan lembar cetak. Murni, tanpa DOM. */

export const DPI = 300;

/**
 * Di bawah ini potongan dianggap akan buram. Sengaja di bawah `DPI`: kartu yang
 * discan 300 dpi lalu dipotong sedikit ke dalam tepinya masih tajam.
 */
export const MIN_DPI = 240;

export const mmToPx = (mm: number) => Math.round((mm / 25.4) * DPI);

export type PhotoSize = {
  id: SizeId;
  label: string;
  width: number;
  height: number;
};

export const PRESETS = [
  { id: "2x3", label: "2×3", width: mmToPx(20), height: mmToPx(30) },
  { id: "3x4", label: "3×4", width: mmToPx(30), height: mmToPx(40) },
  { id: "4x6", label: "4×6", width: mmToPx(40), height: mmToPx(60) },
] as const;

export const CUSTOM = "custom";

export type SizeId = (typeof PRESETS)[number]["id"] | typeof CUSTOM;
export type Counts = Record<SizeId, number>;

/** Batas sisi ukuran bebas, dalam cm. */
export const CUSTOM_MIN_CM = 1;
export const CUSTOM_MAX_CM = 20;

export const PAPERS = {
  // 4R = 4 × 6 inci.
  "4R": { width: 4 * DPI, height: 6 * DPI },
  A4: { width: mmToPx(210), height: mmToPx(297) },
};

export type PaperId = keyof typeof PAPERS;

const MARGIN = mmToPx(3);
const GAP = mmToPx(2);

/** Angka cm dari teks; koma dan titik sama-sama dianggap desimal. */
export function parseCm(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  return Number(normalized);
}

/** 3.5 → "3,5" */
export const formatCm = (cm: number) =>
  String(Math.round(cm * 10) / 10).replace(".", ",");

/** Ukuran bebas sebagai PhotoSize, dibulatkan ke milimeter. */
export function customSize(widthCm: number, heightCm: number): PhotoSize {
  const width = Math.round(widthCm * 10) / 10;
  const height = Math.round(heightCm * 10) / 10;
  return {
    id: CUSTOM,
    label: `${formatCm(width)}×${formatCm(height)}`,
    width: mmToPx(width * 10),
    height: mmToPx(height * 10),
  };
}

/** Berapa foto seukuran ini muat di satu lembar (tegak atau mendatar). */
export function perSheet(paper: PaperId, size: PhotoSize) {
  const { width, height } = PAPERS[paper];
  const count = (w: number, h: number) =>
    Math.max(0, Math.floor((w - 2 * MARGIN + GAP) / (size.width + GAP))) *
    Math.max(0, Math.floor((h - 2 * MARGIN + GAP) / (size.height + GAP)));
  return Math.max(count(width, height), count(height, width));
}

/**
 * Pesan bila teks ukuran bebas tidak bisa dipakai, atau null bila bisa.
 * `size` hanya ada bila pesannya null.
 */
export function checkCustom(
  widthText: string,
  heightText: string,
  paper: PaperId,
): { error: string; size: null } | { error: null; size: PhotoSize } {
  const width = parseCm(widthText);
  const height = parseCm(heightText);
  if (width === null || height === null)
    return {
      error: "Isi lebar dan tinggi dengan angka, misalnya 3,5.",
      size: null,
    };
  const outside = (cm: number) =>
    Math.round(cm * 10) / 10 < CUSTOM_MIN_CM || cm > CUSTOM_MAX_CM;
  if (outside(width) || outside(height))
    return {
      error: `Lebar dan tinggi harus antara ${CUSTOM_MIN_CM} dan ${CUSTOM_MAX_CM} cm.`,
      size: null,
    };
  const size = customSize(width, height);
  if (perSheet(paper, size) === 0)
    return { error: `Ukuran ini tidak muat di kertas ${paper}.`, size: null };
  return { error: null, size };
}

/** Kartu ID-1 (KTP): 85,6 × 54 mm. */
export const KTP_CARD = { width: mmToPx(85.6), height: mmToPx(54) };

const KTP_COLUMNS = 2;
const KTP_ROWS = 5;
const KTP_GAP_X = mmToPx(6.5);
const KTP_GAP_Y = mmToPx(4);
export const KTP_COUNT = KTP_COLUMNS * KTP_ROWS;

/** Satu lembar A4 tegak berisi 10 KTP, 2 × 5, di tengah halaman. */
export function ktpSheet(): Sheet {
  const { width, height } = PAPERS.A4;
  const stepX = KTP_CARD.width + KTP_GAP_X;
  const stepY = KTP_CARD.height + KTP_GAP_Y;
  const left = Math.round((width - (KTP_COLUMNS * stepX - KTP_GAP_X)) / 2);
  const top = Math.round((height - (KTP_ROWS * stepY - KTP_GAP_Y)) / 2);
  return {
    width,
    height,
    items: Array.from({ length: KTP_COUNT }, (_, i) => ({
      size: "ktp" as const,
      x: left + (i % KTP_COLUMNS) * stepX,
      y: top + Math.floor(i / KTP_COLUMNS) * stepY,
      ...KTP_CARD,
    })),
  };
}

export type Placement = {
  size: SizeId | "ktp";
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Sheet = { width: number; height: number; items: Placement[] };

export type Order = { size: PhotoSize; count: number }[];

/** Mengisi baris demi baris, foto yang paling tinggi lebih dulu. */
function fill(width: number, height: number, order: Order) {
  const sheets: Sheet[] = [];
  let x = MARGIN;
  let y = MARGIN;
  let rowHeight = 0;

  const newSheet = () => {
    sheets.push({ width, height, items: [] });
    x = MARGIN;
    y = MARGIN;
    rowHeight = 0;
  };

  const tallestFirst = [...order].sort((a, b) => b.size.height - a.size.height);
  for (const { size, count } of tallestFirst) {
    for (let i = 0; i < count; i++) {
      if (sheets.length === 0) newSheet();
      if (x + size.width > width - MARGIN) {
        x = MARGIN;
        y += rowHeight + GAP;
        rowHeight = 0;
      }
      if (y + size.height > height - MARGIN) newSheet();

      sheets[sheets.length - 1].items.push({
        size: size.id,
        x,
        y,
        width: size.width,
        height: size.height,
      });
      x += size.width + GAP;
      rowHeight = Math.max(rowHeight, size.height);
    }
  }

  return sheets;
}

/** Muat tidaknya setiap foto di lembar selebar dan setinggi ini. */
const fits = (width: number, height: number, order: Order) =>
  order.every(
    ({ size }) =>
      size.width <= width - 2 * MARGIN && size.height <= height - 2 * MARGIN,
  );

/** Kertas dicoba tegak dan mendatar; dipilih yang lembarnya paling sedikit. */
export function arrange(paper: PaperId, order: Order): Sheet[] {
  const { width, height } = PAPERS[paper];
  const used = order.filter((o) => o.count > 0);
  const options = [
    [width, height],
    [height, width],
  ]
    .filter(([w, h]) => fits(w, h, used))
    .map(([w, h]) => fill(w, h, used));
  if (options.length === 0)
    throw new Error(`Ada ukuran foto yang tidak muat di kertas ${paper}.`);
  return options.reduce((best, next) =>
    next.length < best.length ? next : best,
  );
}
