import { DownloadIcon, RefreshCwIcon } from "lucide-react";
import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import {
  DOWNLOADER_SIZE,
  type Downloader,
} from "@/components/use-downloader";
import { megabytes } from "@/lib/files";

/** Sisa yang perlu diunduh, mis. "±105 MB". */
function missingSize({ ytDlp, ffmpeg }: Downloader) {
  const bytes =
    (ytDlp === null ? DOWNLOADER_SIZE.ytDlp : 0) +
    (ffmpeg ? 0 : DOWNLOADER_SIZE.ffmpeg);
  return `±${megabytes(bytes)}`;
}

/** Ajakan memasang yt-dlp dan ffmpeg; hilang setelah keduanya ada. */
export function DownloaderSetup({ tools }: { tools: Downloader }) {
  if (!tools.checked || tools.ready) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-soft p-3 text-sm">
      <DownloadIcon className="size-5 shrink-0 text-primary" />
      <p className="min-w-56 flex-1">
        Unduh Media perlu yt-dlp dan ffmpeg ({missingSize(tools)}), diunduh
        sekali dari rilis resminya di GitHub.
      </p>
      {tools.installing ? (
        <div className="flex w-full items-center gap-3">
          <span className="w-16 text-xs text-muted-foreground">
            {tools.part ?? "Mulai..."}
          </span>
          <div className="flex-1">
            <ProgressBar value={tools.progress} />
          </div>
          <Button variant="outline" onClick={tools.cancel}>
            Batal
          </Button>
        </div>
      ) : (
        <Button onClick={tools.install}>Pasang</Button>
      )}
      {tools.error && (
        <p className="w-full text-sm text-destructive">{tools.error}</p>
      )}
    </div>
  );
}

/** Baris di Pengaturan: versi terpasang dan tombol perbarui. */
export function DownloaderSettings({ tools }: { tools: Downloader }) {
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y text-sm">
        <li className="flex min-h-11 items-center gap-3">
          <span className="flex-1">yt-dlp</span>
          <span className="text-muted-foreground tabular-nums">
            {!tools.checked
              ? "Memeriksa..."
              : (tools.ytDlp ?? "Belum dipasang")}
          </span>
        </li>
        <li className="flex min-h-11 items-center gap-3">
          <span className="flex-1">ffmpeg (LGPL)</span>
          <span className="text-muted-foreground">
            {!tools.checked
              ? "Memeriksa..."
              : tools.ffmpeg
                ? "Terpasang"
                : "Belum dipasang"}
          </span>
        </li>
      </ul>
      {tools.installing ? (
        <div className="flex items-center gap-3">
          <span className="w-16 text-xs text-muted-foreground">
            {tools.part ?? "Mulai..."}
          </span>
          <div className="flex-1">
            <ProgressBar value={tools.progress} />
          </div>
          <Button variant="outline" onClick={tools.cancel}>
            Batal
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {tools.ytDlp !== null && (
            <Button variant="outline" onClick={tools.update}>
              <RefreshCwIcon />
              Perbarui yt-dlp
            </Button>
          )}
          {!tools.ready && tools.checked && (
            <Button onClick={tools.install}>
              Pasang ({missingSize(tools)})
            </Button>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Situs sering berubah. Kalau unduhan mulai gagal, perbarui yt-dlp dulu.
      </p>
      {tools.error && <p className="text-sm text-destructive">{tools.error}</p>}
    </div>
  );
}
