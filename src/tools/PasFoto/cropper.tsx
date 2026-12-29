import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { cropRect, type Crop, type Size } from "./image";

type Props = {
  path: string;
  size: Size | null;
  onSize: (size: Size) => void;
  crop: Crop;
  onChange: (crop: Crop) => void;
  /** Lebar ÷ tinggi bingkai. */
  ratio: number;
  /** Rasio ukuran paling ramping yang dipakai, untuk garis batas potong. */
  narrowest: number;
  /** Oval panduan posisi kepala; tidak dipakai untuk KTP. */
  headGuide: boolean;
};

/** Bingkainya diam; fotonya yang digeser dan diperbesar. */
export function Cropper({
  path,
  size,
  onSize,
  crop,
  onChange,
  ratio,
  narrowest,
  headGuide,
}: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const rect = size && cropRect(size, crop, ratio);
  // Jarak garis batas dari tepi kiri dan kanan bingkai, dalam persen.
  const guideInset = ((1 - narrowest / ratio) / 2) * 100;

  /** Menggeser foto sejauh dx, dy (piksel gambar asli). */
  function move(dx: number, dy: number) {
    if (!size || !rect) return;
    // Mulai dari posisi yang terlihat supaya tidak "macet" di tepi.
    onChange({
      ...crop,
      x: (rect.x + rect.width / 2 - dx) / size.width,
      y: (rect.y + rect.height / 2 - dy) / size.height,
    });
  }

  function onPointerMove(event: PointerEvent) {
    if (!last.current || !rect || !frame.current) return;
    const scale = rect.width / frame.current.clientWidth;
    move(
      (event.clientX - last.current.x) * scale,
      (event.clientY - last.current.y) * scale,
    );
    last.current = { x: event.clientX, y: event.clientY };
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = (rect?.width ?? 0) / 50;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const delta = moves[event.key];
    if (delta) {
      event.preventDefault();
      move(...delta);
    }
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <div
        className="flex h-[55vh] min-h-72 w-full cursor-move touch-none items-center justify-center overflow-hidden rounded-lg bg-muted select-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
      >
        <div
          ref={frame}
          tabIndex={0}
          role="group"
          aria-label="Bingkai potong. Geser dengan tombol panah."
          onKeyDown={onKeyDown}
          // Bingkai mendatar dibatasi lebarnya supaya tidak keluar area.
          className={
            ratio > 1
              ? "relative w-4/5 max-w-[calc(55vh*0.8)] outline-none"
              : "relative h-4/5 outline-none"
          }
          style={{ aspectRatio: ratio }}
        >
          <img
            src={convertFileSrc(path)}
            alt="Foto yang dipotong"
            draggable={false}
            onLoad={(e) =>
              onSize({
                width: e.currentTarget.naturalWidth,
                height: e.currentTarget.naturalHeight,
              })
            }
            className="absolute max-w-none"
            style={
              rect && size
                ? {
                    width: `${(size.width / rect.width) * 100}%`,
                    left: `${(-rect.x / rect.width) * 100}%`,
                    top: `${(-rect.y / rect.height) * 100}%`,
                  }
                : { visibility: "hidden" }
            }
          />
          {/* Bayangan besar menggelapkan bagian yang akan terbuang. */}
          <div className="pointer-events-none absolute inset-0 border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]">
            {/* Batas potongan untuk ukuran yang lebih ramping dari bingkai */}
            {guideInset > 0.5 && (
              <div
                className="absolute inset-y-0 border-x border-dashed border-white/60"
                style={{ left: `${guideInset}%`, right: `${guideInset}%` }}
              />
            )}
            {/* Panduan posisi kepala */}
            {headGuide && (
              <div className="absolute top-[10%] left-1/2 h-[55%] w-[55%] -translate-x-1/2 rounded-[50%] border border-dashed border-white/80" />
            )}
          </div>
        </div>
      </div>

      <label className="flex items-center gap-3 text-sm">
        Zoom
        <input
          type="range"
          min={1}
          max={5}
          step={0.01}
          value={crop.zoom}
          onChange={(e) => onChange({ ...crop, zoom: Number(e.target.value) })}
          className="flex-1 accent-primary"
        />
      </label>
    </div>
  );
}
