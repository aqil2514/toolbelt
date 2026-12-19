import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MODELS } from "./logics";

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

export function ModelSelect({ value, onChange, disabled }: Props) {
  return (
    <div className="flex items-center gap-3">
      <span id="model-label" className="text-sm font-medium">
        Model
      </span>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className="flex-1" aria-labelledby="model-label">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MODELS.map((m) => (
            <SelectItem key={m.value} value={m.value}>
              {m.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
