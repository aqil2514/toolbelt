import { useState } from "react";
import { DownloadIcon } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { Button } from "@/components/ui/button";

type Props = {
  input: string;
  /** Path file hasil sementara. */
  result: string;
  /** Ditambahkan ke nama file asal, misalnya "-4x". */
  suffix: string;
  extensions: string[];
};

/** Tombol simpan. File hasil baru ditulis ke tujuan setelah ditekan. */
export function SaveResult({ input, result, suffix, extensions }: Props) {
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function saveResult() {
    setError("");
    // Gambar tempelan ada di folder cache; cukup sarankan nama filenya.
    const pasted = /[\\/]pasted[\\/]tempel-\d+\.\w+$/.test(input);
    const source = pasted ? input.split(/[\\/]/).pop()! : input;

    const destination = await save({
      defaultPath: source.replace(/\.[^.\\/]+$/, "") + `${suffix}.png`,
      filters: [{ name: "Gambar", extensions }],
    });
    if (!destination) return;
    if (destination === input) {
      setError("File hasil tidak boleh sama dengan file asal.");
      return;
    }

    setSaving(true);
    try {
      await invoke("save_result", { source: result, destination });
      setSaved(destination);
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Button onClick={saveResult} disabled={saving}>
        <DownloadIcon />
        {saving ? "Menyimpan..." : "Simpan hasil"}
      </Button>

      {saved && (
        <div className="flex items-center gap-3 rounded-lg bg-muted p-3 text-sm">
          <span className="min-w-0 flex-1 break-all">Tersimpan: {saved}</span>
          <Button variant="outline" onClick={() => revealItemInDir(saved)}>
            Buka folder
          </Button>
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
