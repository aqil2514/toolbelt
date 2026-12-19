import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BACKGROUNDS } from "./logics";

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

export function BackgroundSelect({ value, onChange, disabled }: Props) {
  return (
    <div className="flex items-center gap-3">
      <span id="background-label" className="text-sm font-medium">
        Latar
      </span>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className="flex-1" aria-labelledby="background-label">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {BACKGROUNDS.map((b) => (
            <SelectItem key={b.value} value={b.value}>
              {b.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
