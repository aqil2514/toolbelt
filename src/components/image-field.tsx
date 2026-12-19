import { useEffect, useRef, useState, type ReactNode } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTab } from "@/tabs/context";

const EXTENSIONS = ["jpg", "jpeg", "png", "webp"];

type Props = {
  /** Path gambar terpilih, atau "" bila belum ada. */
  value: string;
  onChange: (path: string) => void;
  disabled?: boolean;
  /** Menggantikan preview bila ada, mis. skeleton atau hasil proses. */
  children?: ReactNode;
};

/** Memilih gambar lewat dialog, seret-lepas, atau Ctrl+V, lengkap dengan preview. */
export function ImageField({ value, onChange, disabled, children }: Props) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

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
      filters: [{ name: "Gambar", extensions: EXTENSIONS }],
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

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          "flex min-h-40 flex-col lg:min-h-[60vh] items-center justify-center gap-3 rounded-lg border-2 border-dashed p-4 text-center transition-colors",
          dragging && "border-primary bg-muted",
        )}
      >
        {children ||
          (value && (
            <img
              src={convertFileSrc(value)}
              alt="Gambar terpilih"
              className="max-h-[60vh] max-w-full rounded-md"
            />
          ))}
        <span className="text-sm break-all text-muted-foreground">
          {value
            ? value.split(/[\\/]/).pop()
            : "Seret gambar ke sini, atau tekan Ctrl+V"}
        </span>
        <Button variant="outline" onClick={pick} disabled={disabled}>
          {value ? "Ganti gambar" : "Pilih gambar"}
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
