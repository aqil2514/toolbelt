import type { ReactNode } from "react";
import { ToolPage } from "@/components/tool-page";

export type PageProps = {
  /** Fungsi ini sedang dipilih. */
  shown: boolean;
  /** Berkas yang dipilih di beranda. */
  file?: string;
  /** Pilihan fungsi di bawah judul. */
  tabs: ReactNode;
};

/** Ketiga fungsi tetap terpasang supaya isinya tidak hilang saat berpindah. */
export function PdfPage({
  shown,
  tabs,
  main,
  children,
}: {
  shown: boolean;
  tabs: ReactNode;
  main: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={shown ? "flex min-h-full flex-col" : "hidden"}>
      <ToolPage
        title="PDF"
        description="Gabung beberapa PDF, ambil halaman tertentu, atau ubah gambar menjadi PDF."
        note="Berkas tidak diunggah ke internet."
        tabs={tabs}
        main={main}
      >
        {children}
      </ToolPage>
    </div>
  );
}
