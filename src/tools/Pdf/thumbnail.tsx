import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { openPdf } from "./pdfjs";

/** Dokumen untuk pratinjau, ditutup lagi saat tidak dipakai. */
export function usePdf(path: string) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);

  useEffect(() => {
    if (!path) return;
    let stale = false;
    const task = openPdf(path);
    task.promise.then(
      (document) => !stale && setPdf(document),
      // Pratinjau yang gagal cukup dibiarkan kosong; berkasnya tetap bisa dipakai.
      () => {},
    );
    return () => {
      stale = true;
      setPdf(null);
      task.destroy();
    };
  }, [path]);

  return pdf;
}

/** Gambar satu halaman. Baru digambar setelah terlihat di layar. */
export function Thumbnail({
  pdf,
  page,
}: {
  pdf: PDFDocumentProxy | null;
  page: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    });
    observer.observe(canvas.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pdf || !visible) return;
    let stale = false;
    let task: RenderTask | undefined;
    pdf.getPage(page).then(
      (content) => {
        if (stale) return;
        const element = canvas.current!;
        const base = content.getViewport({ scale: 1 });
        const scale = (160 * window.devicePixelRatio) / base.width;
        const viewport = content.getViewport({ scale });
        element.width = viewport.width;
        element.height = viewport.height;
        task = content.render({ canvas: element, viewport });
        task.promise.catch(() => {});
      },
      () => {},
    );
    return () => {
      stale = true;
      task?.cancel();
    };
  }, [pdf, page, visible]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      width={3}
      height={4}
      className="block h-auto w-full rounded-xs border bg-white"
    />
  );
}
