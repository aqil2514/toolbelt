import { PipetteIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export const TRANSPARENT = "transparent";

export type Swatch = {
  /** Warna "#rrggbb", TRANSPARENT, atau penanda lain bila punya ikon. */
  value: string;
  label: string;
  icon?: LucideIcon;
};

type Props = {
  swatches: Swatch[];
  /** Warna "#rrggbb" atau nilai salah satu swatch. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

const CHECKERBOARD =
  "repeating-conic-gradient(#d4d4d4 0 25%, #fff 0 50%) 0 0 / 10px 10px";

const SWATCH =
  "size-9 shrink-0 rounded-full border outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";
const SELECTED = "ring-2 ring-primary ring-offset-2 ring-offset-card";

/** Warna latar: beberapa warna siap pakai plus color picker. */
export function ColorField({
  swatches,
  value,
  onChange,
  disabled,
}: Props) {
  const custom = !swatches.some((s) => s.value === value);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">Latar</span>
      <div className="flex flex-wrap items-center gap-3">
        {swatches.map((swatch) => (
          <button
            key={swatch.value}
            type="button"
            title={swatch.label}
            aria-label={swatch.label}
            aria-pressed={swatch.value === value}
            onClick={() => onChange(swatch.value)}
            disabled={disabled}
            className={cn(
              SWATCH,
              swatch.icon && "flex items-center justify-center",
              swatch.value === value && SELECTED,
            )}
            style={{
              background:
                swatch.value === TRANSPARENT ? CHECKERBOARD : swatch.value,
            }}
          >
            {swatch.icon && <swatch.icon className="size-4" />}
          </button>
        ))}

        <label
          title="Warna lain"
          className={cn(
            SWATCH,
            "relative flex items-center justify-center has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-ring",
            custom && SELECTED,
          )}
          style={custom ? { background: value } : undefined}
        >
          {/* difference membuat ikon tetap terbaca di warna apa pun. */}
          <PipetteIcon
            className={cn("size-4", custom && "text-white mix-blend-difference")}
          />
          <input
            type="color"
            aria-label="Warna lain"
            value={custom ? value : "#00ff00"}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
}
