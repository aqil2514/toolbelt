/** Perhitungan ukuran dan susunan lembar cetak. Murni, tanpa DOM. */

export const DPI = 300;

export const mmToPx = (mm: number) => Math.round((mm / 25.4) * DPI);

export const SIZES = [
  { id: "2x3", label: "2×3", width: mmToPx(20), height: mmToPx(30) },
  { id: "3x4", label: "3×4", width: mmToPx(30), height: mmToPx(40) },
  { id: "4x6", label: "4×6", width: mmToPx(40), height: mmToPx(60) },
] as const;

export type SizeId = (typeof SIZES)[number]["id"];
export type Counts = Record<SizeId, number>;

export const PAPERS = {
  // 4R = 4 × 6 inci.
  "4R": { width: 4 * DPI, height: 6 * DPI },
  A4: { width: mmToPx(210), height: mmToPx(297) },
};

export type PaperId = keyof typeof PAPERS;

const MARGIN = mmToPx(3);
const GAP = mmToPx(2);

export type Placement = {
  size: SizeId;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Sheet = { width: number; height: number; items: Placement[] };

/** Mengisi baris demi baris, foto yang paling tinggi lebih dulu. */
function fill(width: number, height: number, counts: Counts) {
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

  for (const size of [...SIZES].reverse()) {
    for (let i = 0; i < counts[size.id]; i++) {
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

/** Kertas dicoba tegak dan mendatar; dipilih yang lembarnya paling sedikit. */
export function arrange(paper: PaperId, counts: Counts): Sheet[] {
  const { width, height } = PAPERS[paper];
  const portrait = fill(width, height, counts);
  const landscape = fill(height, width, counts);
  return landscape.length < portrait.length ? landscape : portrait;
}
