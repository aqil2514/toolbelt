import { Progress } from "@/components/ui/progress";

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-3">
      <Progress className="flex-1" value={value} />
      <span className="w-12 text-right text-sm tabular-nums">
        {Math.round(value)}%
      </span>
    </div>
  );
}
