import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import { FolderOpenIcon, Trash2Icon } from "lucide-react";
import { DownloaderSettings } from "@/components/downloader-setup";
import { Button } from "@/components/ui/button";
import { UpdateSettings } from "@/components/update-settings";
import { useDownloader } from "@/components/use-downloader";
import { refreshModels, type ModelId } from "@/components/use-model";
import { megabytes } from "@/lib/files";
import { useTab } from "@/tabs/context";

const NAMES: Record<ModelId, string> = {
  realesrgan: "Upscale",
  modnet: "Hapus latar: foto orang",
  isnet: "Hapus latar: objek umum",
  "isnet-anime": "Hapus latar: anime",
  whisper: "Transkrip",
};

type Info = {
  folder: string;
  is_default: boolean;
  models: { id: ModelId; size: number | null }[];
};

export default function Settings() {
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const downloader = useDownloader();

  const load = () => invoke<Info>("models_info").then(setInfo);

  const { active } = useTab();
  useEffect(() => {
    // Model bisa bertambah dari tab lain.
    if (active) load().catch((e) => setError(String(e)));
  }, [active]);

  /** Menjalankan perubahan, lalu memuat ulang daftar dan status model. */
  async function run(label: string, action: () => Promise<unknown>) {
    setError("");
    setBusy(label);
    try {
      await action();
    } catch (e) {
      setError(String(e));
    } finally {
      await Promise.all([load(), refreshModels()]).catch((e) =>
        setError(String(e)),
      );
      setBusy("");
    }
  }

  const move = (path: string | null) =>
    run("Memindahkan model...", () => invoke("set_models_folder", { path }));

  async function pickFolder() {
    const path = await open({
      directory: true,
      title: "Pilih folder model",
      defaultPath: info?.folder,
    });
    if (path) await move(path);
  }

  async function remove(id: ModelId) {
    const sure = await confirm(
      `Hapus model "${NAMES[id]}"? Nanti perlu diunduh lagi.`,
      { title: "Hapus model", kind: "warning" },
    );
    if (sure) await run("Menghapus...", () => invoke("delete_model", { id }));
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Pengaturan</h1>
        <p className="text-sm text-muted-foreground">
          Model AI disimpan di folder ini. Saat lokasinya diganti, model yang
          sudah diunduh ikut dipindahkan.
        </p>
      </header>

      <div className="flex flex-col gap-4 rounded-lg border bg-card p-4">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Lokasi model</span>
          <p className="rounded-lg bg-muted p-3 text-sm break-all">
            {info?.folder ?? "Memuat..."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={pickFolder} disabled={!info || busy !== ""}>
              Ganti lokasi
            </Button>
            {info && !info.is_default && (
              <Button
                variant="outline"
                onClick={() => move(null)}
                disabled={busy !== ""}
              >
                Kembalikan ke bawaan
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() =>
                invoke("open_models_folder").catch((e) => setError(String(e)))
              }
            >
              <FolderOpenIcon />
              Buka folder
            </Button>
          </div>
        </div>

        <ul className="flex flex-col divide-y">
          {info?.models.map(({ id, size }) => (
            <li key={id} className="flex min-h-11 items-center gap-3 text-sm">
              <span className="flex-1">{NAMES[id]}</span>
              <span className="text-muted-foreground tabular-nums">
                {size === null ? "Belum diunduh" : megabytes(size)}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Hapus model ${NAMES[id]}`}
                className={size === null ? "invisible" : undefined}
                onClick={() => remove(id)}
                disabled={busy !== ""}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>

        {busy && (
          <p className="text-sm text-muted-foreground" role="status">
            {busy}
          </p>
        )}
        {error && (
          <pre className="rounded-lg bg-destructive/10 p-3 text-sm whitespace-pre-wrap text-destructive">
            {error}
          </pre>
        )}
      </div>

      <section className="flex flex-col gap-3 rounded-lg border bg-card p-4">
        <header>
          <h2 className="text-sm font-medium">Pengunduh (Unduh Media)</h2>
          <p className="text-xs text-muted-foreground">
            yt-dlp dan ffmpeg diunduh dari rilis resminya di GitHub dan dicek
            checksum-nya. Disimpan di folder data aplikasi, terpisah dari model.
          </p>
        </header>
        <DownloaderSettings tools={downloader} />
      </section>

      <UpdateSettings />
    </div>
  );
}
