import type { LucideIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  options: { value: string; label: string; icon: LucideIcon }[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

/** Pilihan tunggal berupa tombol: ikon di atas, nama di bawah. */
export function IconOptions({
  label,
  options,
  value,
  onChange,
  disabled,
}: Props) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <ToggleGroup
        type="single"
        variant="outline"
        aria-label={label}
        value={value}
        // Klik ulang pada pilihan aktif mengirim "", jadi diabaikan.
        onValueChange={(next) => next && onChange(next)}
        disabled={disabled}
        // Empat pilihan disusun 2x2 supaya namanya tidak berdesakan.
        className={cn(
          "grid w-full",
          options.length === 4 ? "grid-cols-2" : "grid-cols-3",
        )}
      >
        {options.map(({ value, label, icon: Icon }) => (
          <ToggleGroupItem
            key={value}
            value={value}
            className="h-auto flex-col gap-1.5 py-3 data-[state=on]:border-primary"
          >
            <Icon className="size-6" />
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
