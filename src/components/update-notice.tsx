import { useEffect } from "react";
import { ProgressBar } from "@/components/progress-bar";
import { Button } from "@/components/ui/button";
import {
  checkUpdate,
  dismissUpdate,
  installUpdate,
  setTabsBusy,
  useUpdater,
} from "@/components/use-updater";
import { useTabs } from "@/tabs/context";

/** Pemberitahuan versi baru di pojok; tidak menghalangi pemakaian. */
export function UpdateNotice() {
  const { status, version, progress, message, dismissed } = useUpdater();
  const { running } = useTabs();

  useEffect(() => setTabsBusy(running.size > 0), [running]);

  useEffect(() => {
    // Saat pengembangan tidak perlu dicek otomatis.
    if (import.meta.env.PROD) checkUpdate(true);
  }, []);

  const downloading = status === "downloading";
  if (dismissed || (status !== "available" && !downloading)) return null;

  return (
    <div
      role="status"
      className="fixed right-4 bottom-4 z-50 flex w-72 flex-col gap-3 rounded-lg border bg-popover p-4 text-sm shadow-lg"
    >
      <span className="font-semibold">Versi {version} tersedia</span>
      {downloading ? (
        progress === null ? (
          <span className="text-muted-foreground">Mengunduh...</span>
        ) : (
          <ProgressBar value={progress} />
        )
      ) : (
        <>
          {message && <p className="text-destructive">{message}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={dismissUpdate}>
              Nanti
            </Button>
            <Button onClick={installUpdate}>Perbarui</Button>
          </div>
        </>
      )}
    </div>
  );
}
