import { Button } from "@/components/ui/button";

type Props = {
  label: string;
  value: string;
  onPick: () => void;
  disabled?: boolean;
};

export function FileField({ label, value, onPick, disabled }: Props) {
  return (
    <div className="flex items-center gap-3">
      <Button variant="outline" onClick={onPick} disabled={disabled}>
        {label}
      </Button>
      <span className="min-w-0 text-sm break-all text-muted-foreground">
        {value || "Belum dipilih"}
      </span>
    </div>
  );
}
