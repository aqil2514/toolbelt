import { useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { documentDir } from "@tauri-apps/api/path";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { FolderIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { nameOf } from "@/lib/files";
import { useTab, useTabTask } from "@/tabs/context";

export type Saved = { files: string[]; pages: number };

export const sizeText = (bytes: number) =>
  bytes < 1_000_000
    ? `${Math.max(1, Math.round(bytes / 1000))} KB`
    : `${(bytes / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;

export const stemOf = (path: string) => nameOf(path).replace(/\.[^.]+$/, "");

/** Gambar tempelan ada di folder cache yang dihapus saat aplikasi dibuka. */
export const isPasted = (path: string) =>
  /[\\/]pasted[\\/]tempel-\d+\.\w+$/.test(path);

const folderOf = (path: string) => path.replace(/[\\/][^\\/]*$/, "\\");

/** Seret-lepas berkas, hanya saat tab dan fungsi ini sedang tampil. */
export function useDrop(shown: boolean, onDrop: (paths: string[]) => void) {
  const { active } = useTab();
  const [dragging, setDragging] = useState(false);
  // Listener dipasang sekali, jadi butuh nilai yang terbaru.
  const latest = useRef({ on: false, onDrop });
  useEffect(() => {
    latest.current = { on: active && shown, onDrop };
  });

  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent(({ payload }) => {
      const { on, onDrop } = latest.current;
      if (payload.type === "enter") setDragging(on);
      if (payload.type === "leave") setDragging(false);
      if (payload.type === "drop") {
        setDragging(false);
        if (on && payload.paths.length > 0) onDrop(payload.paths);
      }
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  return dragging;
}

/**
 * Memindahkan urutan dengan menyeret pegangannya. Seret-lepas HTML tidak jalan
 * di Tauri, jadi dipakai event pointer. Tiap butir diberi `data-reorder`.
 */
export function useReorder(move: (from: number, to: number) => void) {
  const latest = useRef(move);
  latest.current = move;

  return (index: number) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      event.preventDefault();
      const list = event.currentTarget.closest("[data-reorder-list]");
      let from = index;
      const onMove = (e: PointerEvent) => {
        const item = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>("[data-reorder]");
        if (!item || !list?.contains(item)) return;
        const to = Number(item.dataset.reorder);
        if (to === from) return;
        latest.current(from, to);
        from = to;
      };
      const stop = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
    },
  });
}

export function moved<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Folder tujuan: ikut berkas asal sampai pengguna memilih sendiri. */
export function useFolder(source: string | undefined) {
  const [chosen, setChosen] = useState("");
  const [documents, setDocuments] = useState("");

  useEffect(() => {
    documentDir().then(setDocuments, () => {});
  }, []);

  async function pick() {
    const folder = await open({ directory: true });
    if (folder) setChosen(folder);
  }

  return {
    folder: chosen || (source ? folderOf(source) : documents),
    pick,
  };
}

/** Nama hasil: mengikuti saran sampai pengguna mengetik sendiri. */
export function useName(suggestion: string) {
  const [typed, setTyped] = useState<string | null>(null);
  return [typed ?? suggestion, setTyped] as const;
}

/** Menjalankan satu proses simpan beserta hasil dan galatnya. */
export function useSave() {
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState("");
  useTabTask(busy);

  async function run(command: string, args: Record<string, unknown>) {
    setBusy(true);
    setSaved(null);
    setError("");
    try {
      setSaved(await invoke<Saved>(command, args));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setSaved(null);
    setError("");
  }

  return { busy, saved, error, setError, run, reset };
}

export function NameField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted-foreground">
        Nama hasil
      </span>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        className="h-10 rounded-md border bg-card px-3 text-sm"
      />
    </label>
  );
}

export function FolderField({
  folder,
  pick,
}: {
  folder: string;
  pick: () => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted-foreground">
        Simpan ke
      </span>
      <div className="flex gap-2">
        <div
          title={folder}
          className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-md bg-muted px-3 text-sm"
        >
          <FolderIcon className="size-4 shrink-0" />
          <span className="truncate">{folder}</span>
        </div>
        <Button variant="outline" onClick={pick}>
          Ganti
        </Button>
      </div>
    </div>
  );
}

export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <span className="flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {hint}
        </span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export function SaveStatus({
  saved,
  error,
}: {
  saved: Saved | null;
  error: string;
}) {
  return (
    <>
      {saved && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-lg bg-muted p-3 text-sm"
        >
          <span className="min-w-0 flex-1 break-words">
            Tersimpan:{" "}
            {saved.files.length === 1
              ? nameOf(saved.files[0])
              : `${saved.files.length} berkas`}
            , {saved.pages} halaman
          </span>
          <Button
            variant="outline"
            onClick={() => revealItemInDir(saved.files[0])}
          >
            Buka folder
          </Button>
        </div>
      )}
      {error && (
        <p className="rounded-lg bg-destructive/10 p-3 text-sm break-words text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
