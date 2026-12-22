import type { LucideIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  options: { value: string; label: string; icon?: LucideIcon }[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

/** Pilihan tunggal berupa tombol: ikon di atas (bila ada), nama di bawah. */
export function IconOptions({
  label,
  options,
  value,
  onChange,
  disabled,
}: Props) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold text-muted-foreground">
        {label}
      </span>
      <ToggleGroup
        type="single"
        spacing={1}
        aria-label={label}
        value={value}
        // Klik ulang pada pilihan aktif mengirim "", jadi diabaikan.
        onValueChange={(next) => next && onChange(next)}
        disabled={disabled}
        // Empat pilihan disusun 2x2 supaya namanya tidak berdesakan.
        className={cn(
          "grid w-full rounded-lg bg-muted p-1",
          options.length === 4 ? "grid-cols-2" : "grid-cols-3",
        )}
      >
        {options.map(({ value, label, icon: Icon }) => (
          <ToggleGroupItem
            key={value}
            value={value}
            className="h-auto flex-col gap-1 rounded-md py-2 text-xs text-muted-foreground hover:bg-card/60 data-[state=on]:bg-card data-[state=on]:font-semibold data-[state=on]:text-primary data-[state=on]:shadow-sm"
          >
            {Icon && <Icon className="size-5" />}
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
