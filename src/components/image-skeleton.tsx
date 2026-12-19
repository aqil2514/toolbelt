import { ProgressBar } from "@/components/progress-bar";

/** Pengganti gambar selama diproses. Tanpa `progress`, hanya teks. */
export function ImageSkeleton({ progress }: { progress?: number }) {
  return (
    <div
      className="relative aspect-4/3 max-h-[calc(100vh-17rem)] min-h-48 w-full"
      role="status"
    >
      <div className="absolute inset-0 animate-pulse rounded-lg bg-muted-foreground/20" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8">
        <span className="text-sm font-medium">Memproses...</span>
        {progress !== undefined && (
          <div className="w-full rounded-lg bg-background p-3">
            <ProgressBar value={progress} />
          </div>
        )}
      </div>
    </div>
  );
}
