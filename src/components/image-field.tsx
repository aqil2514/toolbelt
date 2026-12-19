import { useEffect, useRef, useState, type ReactNode } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { ImageIcon } from "lucide-react";
import { DropZone } from "@/components/drop-zone";
import { Button } from "@/components/ui/button";
import { useImageSize } from "@/components/use-image-size";
import { IMAGE_EXTENSIONS, nameOf } from "@/lib/files";
import { cn } from "@/lib/utils";
import { useTab } from "@/tabs/context";

type Props = {
  /** Path gambar terpilih, atau "" bila belum ada. */
  value: string;
  onChange: (path: string) => void;
  disabled?: boolean;
  /** Menggantikan preview bila ada, mis. skeleton atau hasil proses. */
  children?: ReactNode;
  /** Alamat gambar hasil, untuk menampilkan ukuran barunya. */
  output?: string;
  /** Lama proses yang menghasilkan `output`. */
  seconds?: number;
};

function duration(seconds: number) {
  const total = Math.max(1, Math.round(seconds));
  return total < 60
    ? `${total} dtk`
    : `${Math.floor(total / 60)} mnt ${total % 60} dtk`;
}

const KEY = "rounded border border-b-2 px-1.5 font-mono text-xs";

/** Memilih gambar lewat dialog, seret-lepas, atau Ctrl+V, lengkap dengan preview. */
export function ImageField({
  value,
  onChange,
  disabled,
  children,
  output,
  seconds,
}: Props) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const size = useImageSize(value ? convertFileSrc(value) : undefined);
  const resultSize = useImageSize(output);

  // Listener di bawah dipasang sekali, jadi butuh props yang terbaru.
  const { active: tabActive } = useTab();
  const latest = useRef({ onChange, disabled, tabActive });
  useEffect(() => {
    latest.current = { onChange, disabled, tabActive };
  });

  function active() {
    return latest.current.tabActive && !latest.current.disabled;
  }

  async function select(path: string) {
    setError("");
    try {
      await invoke("allow_preview", { path });
      latest.current.onChange(path);
    } catch (e) {
      setError(String(e));
    }
  }

  async function pick() {
    const path = await open({
      filters: [{ name: "Gambar", extensions: IMAGE_EXTENSIONS }],
    });
    if (path) await select(path);
  }

  async function paste(file: File) {
    setError("");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      await select(await invoke<string>("save_pasted", bytes));
    } catch (e) {
      setError(String(e));
    }
  }

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const file = [...(event.clipboardData?.files ?? [])].find((f) =>
        f.type.startsWith("image/"),
      );
      if (file && active()) {
        event.preventDefault();
        paste(file);
      }
    }
    window.addEventListener("paste", onPaste);

    // Seret-lepas ditangani Tauri, sehingga yang diterima adalah path file.
    const unlisten = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "enter") setDragging(active());
      if (payload.type === "leave") setDragging(false);
      if (payload.type === "drop") {
        setDragging(false);
        if (active() && payload.paths.length > 0) select(payload.paths[0]);
      }
    });

    return () => {
      window.removeEventListener("paste", onPaste);
      unlisten.then((stop) => stop());
    };
    // Fungsi di atas hanya membaca ref dan setter, jadi aman dipasang sekali.
  }, []);

  const dimensions = (s: { width: number; height: number }) =>
    `${s.width} × ${s.height}`;

  return (
    <div className="flex flex-1 flex-col gap-2">
      <div
        className={cn(
          "flex min-h-72 flex-1 flex-col rounded-lg border bg-card transition-colors",
          value && dragging && "border-primary bg-soft",
        )}
      >
        {!value ? (
          <DropZone
            icon={ImageIcon}
            title="Seret gambar ke sini"
            hint={
              <>
                JPG, PNG, atau WebP. Bisa juga tempel dengan{" "}
                <kbd className={KEY}>Ctrl</kbd> <kbd className={KEY}>V</kbd>
              </>
            }
            dragging={dragging}
          >
            <Button onClick={pick} disabled={disabled} className="h-9 px-5">
              Pilih gambar
            </Button>
          </DropZone>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 items-center justify-center p-3">
              {children || (
                <img
                  src={convertFileSrc(value)}
                  alt="Gambar terpilih"
                  className="max-h-[calc(100vh-17rem)] max-w-full rounded-md"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-3 text-sm text-muted-foreground">
              <span className="font-semibold break-all text-foreground">
                {nameOf(value)}
              </span>
              {size && (
                <span className="tabular-nums">
                  {dimensions(size)}
                  {resultSize &&
                    dimensions(resultSize) !== dimensions(size) &&
                    ` → ${dimensions(resultSize)}`}
                </span>
              )}
              <span className="ml-auto flex items-center gap-2">
                {output && seconds !== undefined && (
                  <span className="rounded-full bg-green-600/10 px-2.5 py-0.5 text-xs font-semibold text-green-700 dark:text-green-400">
                    Selesai dalam {duration(seconds)}
                  </span>
                )}
                <Button variant="ghost" onClick={pick} disabled={disabled}>
                  Ganti gambar
                </Button>
              </span>
            </div>
          </>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
