import { useEffect, useRef, useState } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  CheckIcon,
  CircleAlertIcon,
  ClockIcon,
  FilesIcon,
  FolderOpenIcon,
  LoaderCircleIcon,
  XIcon,
} from "lucide-react";
import { DropZone } from "@/components/drop-zone";
import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import { toWav } from "@/tools/Transcribe/audio";
import { AUDIO_EXTENSIONS, IMAGE_EXTENSIONS, nameOf } from "@/lib/files";
import { cn } from "@/lib/utils";
import { useTab } from "@/tabs/context";

/** Alat yang bisa memproses banyak berkas lewat antrean di Rust. */
export type QueueTool = "upscaler" | "hapus-latar" | "transkrip";

type Status = "menunggu" | "diproses" | "selesai" | "gagal";

type Item = {
  id: string;
  sumber: string;
  status: Status;
  hasil?: string;
  pesan?: string;
};

type Queue = {
  folderTujuan: string;
  akhiran: string;
  berkas: Item[];
};

type Snapshot = { antrean: Queue; berjalan: boolean; sekarang: string | null };

type QueueEvent =
  | { jenis: "antrean"; snapshot: Snapshot }
  | { jenis: "progres"; id: string; persen: number };

/**
 * Antrean satu alat. Antreannya dipegang Rust, jadi tetap berjalan saat tab
 * dipindah atau ditutup, dan semua tab alat yang sama melihat daftar yang sama.
 */
export function useQueue(tool: QueueTool) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [progress, setProgress] = useState<{ id: string; persen: number }>();
  const [folder, setFolder] = useState("");
  const [adding, setAdding] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const channel = new Channel<QueueEvent>();
    channel.onmessage = (event) => {
      if (event.jenis === "antrean") setSnapshot(event.snapshot);
      else setProgress({ id: event.id, persen: event.persen });
    };
    invoke<Snapshot>("queue_watch", { alat: tool, onEvent: channel })
      .then((first) => {
        setSnapshot(first);
        setFolder((current) => current || first.antrean.folderTujuan);
      })
      .catch((e) => setError(String(e)));
  }, [tool]);

  async function call(command: string, args: Record<string, unknown> = {}) {
    setError("");
    try {
      setSnapshot(await invoke<Snapshot>(command, { alat: tool, ...args }));
    } catch (e) {
      setError(String(e));
    }
  }

  /** `paths` boleh berisi berkas dan folder (dibuka satu tingkat). */
  async function add(paths: string[]) {
    setError("");
    if (tool !== "transkrip") return call("queue_add", { paths });

    // Rekaman diubah dulu ke WAV di sini, karena decoder-nya milik WebView.
    try {
      const files = await invoke<string[]>("queue_expand", {
        alat: tool,
        paths,
      });
      if (files.length === 0)
        throw new Error("Tidak ada rekaman di pilihan ini.");
      const failed: string[] = [];
      for (const [i, file] of files.entries()) {
        setAdding(`Menyiapkan ${i + 1} dari ${files.length}: ${nameOf(file)}`);
        try {
          await invoke("allow_media", { path: file });
          const wav = await toWav(file);
          setSnapshot(
            await invoke<Snapshot>("queue_add_audio", wav, {
              headers: { sumber: encodeURIComponent(file) },
            }),
          );
        } catch {
          failed.push(nameOf(file));
        }
      }
      if (failed.length > 0)
        setError(`Tidak bisa dibaca: ${failed.join(", ")}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAdding("");
    }
  }

  const extensions = tool === "transkrip" ? AUDIO_EXTENSIONS : IMAGE_EXTENSIONS;

  async function pickFiles() {
    const paths = await open({
      multiple: true,
      filters: [{ name: "Berkas", extensions }],
    });
    if (paths && paths.length > 0) await add(paths);
  }

  async function pickFolder() {
    const path = await open({ directory: true });
    if (path) await add([path]);
  }

  async function pickTarget() {
    const path = await open({
      directory: true,
      defaultPath: folder || undefined,
    });
    if (path) setFolder(path);
  }

  const items = snapshot?.antrean.berkas ?? [];
  const running = snapshot?.berjalan ?? false;

  return {
    tool,
    items,
    running,
    current: snapshot?.sekarang ?? null,
    progress,
    waiting: items.filter((i) => i.status === "menunggu").length,
    finished: items.filter(
      (i) => i.status === "selesai" || i.status === "gagal",
    ).length,
    folder,
    adding,
    error,
    add,
    pickFiles,
    pickFolder,
    pickTarget,
    start: (pengaturan: unknown, akhiran: string) =>
      call("queue_start", { pengaturan, folderTujuan: folder, akhiran }),
    stop: () => call("queue_stop"),
    cancel: (id: string) => call("queue_cancel", { id }),
    remove: (id: string) => call("queue_remove", { id }),
    clear: () => call("queue_clear"),
  };
}

export type QueueState = ReturnType<typeof useQueue>;

const STATUS: Record<Status, { label: string; icon: typeof ClockIcon }> = {
  menunggu: { label: "Menunggu", icon: ClockIcon },
  diproses: { label: "Diproses", icon: LoaderCircleIcon },
  selesai: { label: "Selesai", icon: CheckIcon },
  gagal: { label: "Gagal", icon: CircleAlertIcon },
};

/** Daftar berkas di antrean; berkas dan folder bisa diseret ke sini. */
export function QueueList({ queue }: { queue: QueueState }) {
  const [dragging, setDragging] = useState(false);
  const { active: tabActive } = useTab();
  const latest = useRef({ add: queue.add, tabActive });
  useEffect(() => {
    latest.current = { add: queue.add, tabActive };
  });

  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent(({ payload }) => {
      const { add, tabActive } = latest.current;
      if (payload.type === "enter") setDragging(tabActive);
      if (payload.type === "leave") setDragging(false);
      if (payload.type === "drop") {
        setDragging(false);
        if (tabActive && payload.paths.length > 0) add(payload.paths);
      }
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  const kind = queue.tool === "transkrip" ? "rekaman" : "gambar";
  const buttons = (
    <>
      <Button onClick={queue.pickFiles} disabled={queue.adding !== ""}>
        <FilesIcon />
        Tambah berkas
      </Button>
      <Button
        variant="outline"
        onClick={queue.pickFolder}
        disabled={queue.adding !== ""}
      >
        <FolderOpenIcon />
        Tambah folder
      </Button>
    </>
  );

  return (
    <div
      className={cn(
        "flex min-h-72 flex-1 flex-col rounded-lg border bg-card transition-colors",
        queue.items.length > 0 && dragging && "border-primary bg-soft",
      )}
    >
      {queue.items.length === 0 ? (
        <DropZone
          icon={FilesIcon}
          title={`Seret beberapa ${kind} atau satu folder ke sini`}
          hint="Semua dikerjakan satu per satu dengan pengaturan yang sama."
          dragging={dragging}
        >
          <div className="flex flex-wrap justify-center gap-2">{buttons}</div>
        </DropZone>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 border-b p-3">
            {buttons}
            <span className="flex-1" />
            <span className="text-sm text-muted-foreground tabular-nums">
              {queue.items.length} berkas · {queue.waiting} menunggu
            </span>
            {queue.finished > 0 && (
              <Button variant="ghost" onClick={queue.clear}>
                Bersihkan yang selesai
              </Button>
            )}
          </div>
          <ul className="max-h-[calc(100vh-17rem)] flex-1 overflow-auto">
            {queue.items.map((item) => (
              <Row key={item.id} item={item} queue={queue} />
            ))}
          </ul>
        </>
      )}
      {queue.adding && (
        <p
          className="border-t px-3 py-2 text-sm text-muted-foreground"
          role="status"
        >
          {queue.adding}
        </p>
      )}
    </div>
  );
}

function Row({ item, queue }: { item: Item; queue: QueueState }) {
  const { label, icon: Icon } = STATUS[item.status];
  const working = item.status === "diproses";
  const percent =
    working && queue.progress?.id === item.id
      ? queue.progress.persen
      : undefined;

  return (
    <li className="flex flex-col gap-1.5 border-b px-3 py-2.5 last:border-b-0">
      <div className="flex items-center gap-3 text-sm">
        <Icon
          className={cn(
            "size-4 shrink-0",
            working && "animate-spin text-primary",
            item.status === "selesai" && "text-green-600",
            item.status === "gagal" && "text-destructive",
            item.status === "menunggu" && "text-muted-foreground",
          )}
        />
        <span
          className="min-w-0 flex-1 truncate font-medium"
          title={item.sumber}
        >
          {nameOf(item.sumber)}
        </span>
        <span
          className={cn(
            "shrink-0 text-xs text-muted-foreground tabular-nums",
            item.status === "gagal" && "text-destructive",
          )}
        >
          {percent !== undefined ? `${Math.round(percent)}%` : label}
        </span>
        {item.status === "selesai" && item.hasil && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => revealItemInDir(item.hasil!)}
          >
            Buka folder
          </Button>
        )}
        {(item.status === "menunggu" || working) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => queue.cancel(item.id)}
          >
            Batal
          </Button>
        )}
        {!working && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Hapus ${nameOf(item.sumber)} dari daftar`}
            onClick={() => queue.remove(item.id)}
          >
            <XIcon />
          </Button>
        )}
      </div>
      {percent !== undefined && <ProgressBar value={percent} />}
      {item.status === "gagal" && item.pesan && (
        <p className="pl-7 text-xs break-words text-destructive">
          {item.pesan}
        </p>
      )}
    </li>
  );
}

type ControlsProps = {
  queue: QueueState;
  /** Pengaturan alat saat ini; berlaku untuk semua berkas. */
  settings: unknown;
  /** Akhiran nama yang disarankan untuk pengaturan ini, mis. "_4x". */
  defaultSuffix: string;
  /** Contoh ekstensi hasil, mis. "png" atau "txt dan .srt". */
  extension: string;
  /** Model belum diunduh, dsb. */
  ready: boolean;
};

/** Folder tujuan, akhiran nama, dan tombol mulai/hentikan. */
export function QueueControls({
  queue,
  settings,
  defaultSuffix,
  extension,
  ready,
}: ControlsProps) {
  const [suffix, setSuffix] = useState<string>();
  // Pengaturan berubah: akhiran kembali ke saran yang baru.
  useEffect(() => setSuffix(undefined), [defaultSuffix]);
  const shown = suffix ?? defaultSuffix;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Folder tujuan</span>
        <Button
          variant="outline"
          onClick={queue.pickTarget}
          disabled={queue.running}
          className="justify-start"
        >
          <FolderOpenIcon />
          <span className="truncate">
            {queue.folder ? nameOf(queue.folder) : "Pilih folder"}
          </span>
        </Button>
        {queue.folder && (
          <span className="text-xs break-all text-muted-foreground">
            {queue.folder}
          </span>
        )}
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Akhiran nama
        <input
          type="text"
          value={shown}
          onChange={(e) => setSuffix(e.target.value)}
          disabled={queue.running}
          placeholder="(tanpa akhiran)"
          className="h-9 rounded-md border bg-background px-2 text-sm font-normal outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
        />
        <span className="text-xs font-normal text-muted-foreground">
          Contoh: foto{shown}.{extension}
        </span>
      </label>

      {queue.running ? (
        <Button variant="outline" onClick={queue.stop}>
          Hentikan semua
        </Button>
      ) : (
        <Button
          onClick={() => queue.start(settings, shown)}
          disabled={
            !ready ||
            queue.waiting === 0 ||
            !queue.folder ||
            queue.adding !== ""
          }
        >
          {queue.waiting > 0 ? `Mulai (${queue.waiting} berkas)` : "Mulai"}
        </Button>
      )}
      {queue.running && (
        <p className="text-xs text-muted-foreground">
          Antrean tetap berjalan walau tab ini ditutup. Pengaturan baru berlaku
          setelah antrean dihentikan dan dimulai lagi.
        </p>
      )}

      {queue.error && (
        <pre className="max-h-48 overflow-auto rounded-lg bg-destructive/10 p-3 text-sm whitespace-pre-wrap text-destructive">
          {queue.error}
        </pre>
      )}
    </div>
  );
}

/** Pilihan satu berkas atau banyak berkas di atas halaman alat. */
export function ModeSwitch({
  value,
  onChange,
}: {
  value: "satu" | "banyak";
  onChange: (value: "satu" | "banyak") => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Jumlah berkas"
      className="flex gap-1 rounded-md bg-muted p-1 text-sm self-start"
    >
      {(
        [
          ["satu", "Satu berkas"],
          ["banyak", "Banyak berkas"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "rounded px-3 py-1",
            value === id
              ? "bg-background font-semibold shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
