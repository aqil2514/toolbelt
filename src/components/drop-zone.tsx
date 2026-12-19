import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  icon: LucideIcon;
  title: string;
  hint: ReactNode;
  dragging: boolean;
  /** Tombol pilih berkas. */
  children: ReactNode;
};

/** Tampilan kotak masukan selama belum ada berkas. */
export function DropZone({
  icon: Icon,
  title,
  hint,
  dragging,
  children,
}: Props) {
  return (
    <div
      className={cn(
        "m-3 flex min-h-56 flex-1 flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed p-4 text-center transition-colors",
        dragging && "border-primary bg-soft",
      )}
    >
      <span className="flex size-16 items-center justify-center rounded-lg bg-soft text-primary">
        <Icon className="size-8" />
      </span>
      <span className="font-semibold">{title}</span>
      <span className="text-sm text-muted-foreground">{hint}</span>
      {children}
    </div>
  );
}
