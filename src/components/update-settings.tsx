import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { Button } from "@/components/ui/button";
import {
  checkUpdate,
  installUpdate,
  useUpdater,
} from "@/components/use-updater";

/** Bagian pembaruan di halaman Pengaturan. */
export function UpdateSettings() {
  const { status, version, message } = useUpdater();
  const [current, setCurrent] = useState("");

  useEffect(() => {
    getVersion().then(setCurrent);
  }, []);

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <header>
        <h2 className="text-sm font-medium">Pembaruan</h2>
        <p className="text-xs text-muted-foreground">
          Versi terpasang: {current || "..."}
          {status === "latest" && ". Sudah yang terbaru."}
          {status === "available" && `. Versi ${version} tersedia.`}
          {status === "downloading" && `. Mengunduh versi ${version}...`}
        </p>
      </header>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() => checkUpdate()}
          disabled={status === "checking" || status === "downloading"}
        >
          {status === "checking" ? "Mengecek..." : "Cek pembaruan"}
        </Button>
        {status === "available" && (
          <Button onClick={installUpdate}>Perbarui</Button>
        )}
      </div>
      {message && <p className="text-sm text-destructive">{message}</p>}
    </section>
  );
}
