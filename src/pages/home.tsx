import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import {
  CombineIcon,
  FileTextIcon,
  FileUpIcon,
  ScissorsIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DOWNLOADER_SIZE, useDownloader } from "@/components/use-downloader";
import type { ModelId } from "@/components/use-model";
import {
  AUDIO_EXTENSIONS,
  extensionOf,
  IMAGE_EXTENSIONS,
  megabytes,
  nameOf,
} from "@/lib/files";
import { cn } from "@/lib/utils";
import { useTab, useTabs } from "@/tabs/context";
import { TOOLS } from "@/tools/list";

/** Ukuran unduhan tiap model, dalam byte. */
const DOWNLOAD: Record<ModelId, number> = {
  realesrgan: 45_474_481,
  modnet: 25_888_640,
  isnet: 178_648_008,
  "isnet-anime": 176_069_933,
  whisper: 487_601_967,
};

type Installed = { id: ModelId; size: number | null }[];

const GROUPS = [
  // Pintu masuk dari internet; hasilnya bisa diteruskan ke alat lain.
  { title: "Tautan", accepts: "link", formats: "http  https" },
  { title: "Gambar", accepts: "image", formats: "jpg  png  webp" },
  { title: "Suara", accepts: "audio", formats: "mp3  m4a  wav  mp4 …" },
  { title: "Dokumen", accepts: "pdf", formats: "pdf  jpg  png  webp" },
];

function statusOf(models: ModelId[], installed: Installed) {
  const ready = models.filter((id) =>
    installed.some((m) => m.id === id && m.size !== null),
  ).length;
  if (ready === models.length) return { ready: true, text: "Siap" };
  if (ready > 0)
    return { ready: true, text: `${ready} dari ${models.length} siap` };
  return { ready: false, text: `Unduh ${megabytes(DOWNLOAD[models[0]])}` };
}

export default function Home() {
  const { id, active } = useTab();
  const { navigate } = useTabs();
  const [installed, setInstalled] = useState<Installed | null>(null);
  /** Gambar atau PDF yang menunggu pilihan tool. */
  const [file, setFile] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const downloader = useDownloader();

  useEffect(() => {
    // Model bisa bertambah dari tab lain.
    if (active)
      invoke<{ models: Installed }>("models_info")
        .then((info) => setInstalled(info.models))
        .catch((e) => setError(String(e)));
  }, [active]);

  /** Gambar dan PDF menunggu pilihan; rekaman langsung ke Transkrip. */
  async function take(path: string) {
    setError("");
    setFile("");
    const extension = extensionOf(path);
    try {
      if (IMAGE_EXTENSIONS.includes(extension)) {
        await invoke("allow_preview", { path });
        setFile(path);
      } else if (extension === "pdf") {
        setFile(path);
      } else if (AUDIO_EXTENSIONS.includes(extension)) {
        await invoke("allow_media", { path });
        navigate(id, "/transcribe", path);
      } else {
        setError("Berkas ini tidak didukung. Pilih gambar, rekaman, atau PDF.");
      }
    } catch (e) {
      setError(String(e));
    }
  }

  async function pick() {
    const path = await open({
      filters: [
        {
          name: "Gambar, rekaman, atau PDF",
          extensions: [...IMAGE_EXTENSIONS, ...AUDIO_EXTENSIONS, "pdf"],
        },
      ],
    });
    if (path) await take(path);
  }

  // Listener dipasang sekali, jadi butuh nilai yang terbaru.
  const latest = useRef({ active, take });
  useEffect(() => {
    latest.current = { active, take };
  });

  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent(({ payload }) => {
      const { active, take } = latest.current;
      if (payload.type === "enter") setDragging(active);
      if (payload.type === "leave") setDragging(false);
      if (payload.type === "drop") {
        setDragging(false);
        if (active && payload.paths.length > 0) take(payload.paths[0]);
      }
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  const total = installed?.reduce((sum, m) => sum + (m.size ?? 0), 0);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col gap-6">
      <h1 className="text-xl font-bold tracking-tight">Toolbelt</h1>

      <div className="flex flex-col gap-2">
        <div
          className={cn(
            "flex flex-wrap items-center gap-3 rounded-md border border-dashed border-muted-foreground/60 px-4 py-3 text-sm transition-colors",
            dragging && "border-primary bg-soft",
          )}
        >
          <FileUpIcon className="size-5 shrink-0 text-muted-foreground" />
          {file ? (
            <>
              <span className="min-w-0 flex-1 font-semibold break-all">
                {nameOf(file)}
              </span>
              {extensionOf(file) === "pdf" ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() => navigate(id, "/pdf", file, "gabung")}
                  >
                    <CombineIcon />
                    Gabung
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => navigate(id, "/pdf", file, "pisah")}
                  >
                    <ScissorsIcon />
                    Pisah
                  </Button>
                </>
              ) : (
                <>
                  {TOOLS.filter((t) => t.accepts === "image").map((tool) => (
                    <Button
                      key={tool.path}
                      variant="outline"
                      onClick={() => navigate(id, tool.path, file)}
                    >
                      <tool.icon />
                      {tool.label}
                    </Button>
                  ))}
                  <Button
                    variant="outline"
                    onClick={() => navigate(id, "/pdf", file)}
                  >
                    <FileTextIcon />
                    Jadikan PDF
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                size="icon"
                aria-label="Batal"
                onClick={() => setFile("")}
              >
                <XIcon />
              </Button>
            </>
          ) : (
            <>
              <span className="flex-1 text-muted-foreground">
                <b className="font-semibold text-foreground">
                  Seret berkas ke sini
                </b>
                , lalu pilih mau diapakan.
              </span>
              <Button variant="link" onClick={pick}>
                Pilih berkas
              </Button>
            </>
          )}
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>

      {GROUPS.map((group) => (
        <table
          key={group.accepts}
          className="w-full table-fixed border-collapse text-sm"
        >
          <thead>
            <tr className="border-b border-foreground text-left text-xs text-muted-foreground">
              <th className="w-44 pb-2 text-sm text-foreground">
                {group.title}
              </th>
              <th className="pb-2 font-semibold">Kegunaan</th>
              <th className="hidden w-44 pb-2 font-semibold lg:table-cell">
                Menerima
              </th>
              <th className="w-32 pb-2 font-semibold">Model</th>
            </tr>
          </thead>
          <tbody>
            {TOOLS.filter((t) => t.accepts === group.accepts).map((tool) => {
              const status =
                tool.accepts === "link"
                  ? downloader.checked && {
                      ready: downloader.ready,
                      text: downloader.ready
                        ? "Siap"
                        : `Unduh ${megabytes(DOWNLOADER_SIZE.ytDlp + DOWNLOADER_SIZE.ffmpeg)}`,
                    }
                  : tool.models.length === 0
                  ? { ready: true, text: "Siap" }
                  : installed && statusOf(tool.models, installed);
              return (
                <tr
                  key={tool.path}
                  // Seluruh baris bisa diklik; tombol namanya untuk keyboard.
                  onClick={() => navigate(id, tool.path)}
                  className="cursor-pointer border-b hover:bg-muted"
                >
                  <td className="py-4">
                    <button
                      type="button"
                      className="flex items-center gap-3 text-[15px] font-semibold"
                    >
                      <tool.icon className="size-5 shrink-0" />
                      {tool.label}
                    </button>
                    {tool.composable && (
                      <span
                        title="Bisa dipakai sebagai langkah lanjutan di Unduh Media"
                        className="mt-1 ml-8 inline-block rounded-full bg-soft px-2 py-0.5 text-[11px] font-medium text-primary"
                      >
                        bisa dirangkai
                      </span>
                    )}
                  </td>
                  <td className="py-4 pr-3 text-muted-foreground">
                    {tool.description}
                  </td>
                  <td className="hidden py-4 font-mono text-xs whitespace-pre text-muted-foreground lg:table-cell">
                    {group.formats}
                  </td>
                  <td className="py-4 tabular-nums">
                    {status && (
                      <span className="flex items-center gap-2">
                        <span
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            status.ready
                              ? "bg-green-600"
                              : "border border-muted-foreground",
                          )}
                        />
                        {status.text}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ))}

      <div className="mt-auto flex flex-wrap justify-between gap-2 text-xs text-muted-foreground tabular-nums">
        <span>Semua diproses di komputer ini.</span>
        {total !== undefined && (
          <span>Model tersimpan: {megabytes(total)}</span>
        )}
      </div>
    </div>
  );
}
