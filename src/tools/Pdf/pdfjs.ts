import { convertFileSrc } from "@tauri-apps/api/core";
// Build "legacy" supaya WebView2 versi lama tetap bisa menampilkan pratinjau.
import {
  getDocument,
  GlobalWorkerOptions,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

/** Membuka PDF untuk pratinjau. Berkasnya harus sudah diizinkan `pdf_info`. */
export const openPdf = (path: string) =>
  getDocument({ url: convertFileSrc(path) });
