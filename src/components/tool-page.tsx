import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Props = {
  title: string;
  /** Masukan dan hasil: kolom kiri yang lebar. */
  main: ReactNode;
  /** Pengaturan dan tombol: kolom kanan. */
  children: ReactNode;
};

/** Kerangka halaman tool. Dua kolom di jendela lebar, satu kolom jika sempit. */
export function ToolPage({ title, main, children }: Props) {
  return (
    <Card className="mx-auto w-full max-w-xl lg:max-w-6xl">
      <CardHeader>
        <CardTitle className="text-xl">{title}</CardTitle>
      </CardHeader>

      <CardContent className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-6">
        <div className="min-w-0">{main}</div>
        <div className="flex min-w-0 flex-col gap-4">{children}</div>
      </CardContent>
    </Card>
  );
}
