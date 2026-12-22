import type { ReactNode } from "react";
import { LockIcon } from "lucide-react";

type Props = {
  title: string;
  description: string;
  /** Catatan kecil di dasar panel pengaturan. */
  note: string;
  /** Pilihan di bawah judul, mis. fungsi di alat PDF. */
  tabs?: ReactNode;
  /** Masukan dan hasil: kolom kiri yang lebar. */
  main: ReactNode;
  /** Pengaturan dan tombol: panel kanan. */
  children: ReactNode;
};

/** Kerangka halaman tool. Dua kolom, atau satu kolom di jendela yang sempit. */
export function ToolPage({
  title,
  description,
  note,
  tabs,
  main,
  children,
}: Props) {
  return (
    <div className="flex min-h-full flex-col gap-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      {tabs}

      <div className="grid flex-1 gap-4 md:grid-cols-[minmax(0,1fr)_17rem] lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-5">
        <div className="flex min-w-0 flex-col gap-3">{main}</div>
        {/* Tombol di panel ini dibuat lebih tinggi agar mudah ditekan. */}
        <aside className="flex min-w-0 flex-col gap-4 rounded-lg border bg-card p-4 [&_[data-slot=button][data-size=default]]:h-10">
          {children}
          <p className="mt-auto flex items-center gap-2 pt-2 text-xs text-muted-foreground">
            <LockIcon className="size-3.5 shrink-0" />
            {note}
          </p>
        </aside>
      </div>
    </div>
  );
}
