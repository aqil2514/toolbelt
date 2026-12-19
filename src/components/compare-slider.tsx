import { useState } from "react";

type Props = {
  before: string;
  after: string;
  /** Keterangan di sisi hasil, mis. "Hasil 4x". */
  afterLabel?: string;
};

/** Menumpuk dua gambar; kiri garis = sebelum, kanan garis = sesudah. */
export function CompareSlider({ before, after, afterLabel = "Hasil" }: Props) {
  const [position, setPosition] = useState(50);

  return (
    <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-lg select-none">
      {/* Kotak-kotak di belakang supaya bagian transparan terlihat. */}
      <div
        className="absolute inset-y-0 right-0 bg-[repeating-conic-gradient(#d4d4d4_0_25%,#fff_0_50%)] bg-size-[16px_16px]"
        style={{ left: `${position}%` }}
      />
      <img
        src={after}
        alt="Sesudah"
        draggable={false}
        className="relative block max-h-[calc(100vh-17rem)] max-w-full"
        style={{ clipPath: `inset(0 0 0 ${position}%)` }}
      />
      <img
        src={before}
        alt="Sebelum"
        draggable={false}
        className="absolute inset-0 size-full"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      />

      <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/65 px-2.5 py-1 text-xs text-white">
        Asli
      </span>
      <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-black/65 px-2.5 py-1 text-xs text-white">
        {afterLabel}
      </span>

      <input
        type="range"
        min={0}
        max={100}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label="Bandingkan sebelum dan sesudah"
        className="peer absolute inset-0 m-0 size-full cursor-ew-resize opacity-0"
      />
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow peer-focus-visible:bg-ring"
        style={{ left: `${position}%` }}
      >
        <span className="absolute top-1/2 left-1/2 flex size-8 -translate-1/2 items-center justify-center rounded-full bg-white text-sm text-neutral-700 shadow">
          ‹›
        </span>
      </div>
    </div>
  );
}
