import { Link, Outlet, useLocation } from "react-router-dom";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ToolSidebar } from "@/components/tool-sidebar";
import { cn } from "@/lib/utils";
import { SETTINGS, TOOLS } from "@/tools/list";
import { useRemoveBackground } from "@/tools/RemoveBackground/logics";
import { useUpscale } from "@/tools/Upscaler/logics";
import { useTranscribe } from "@/tools/Transcribe/logics";
import { usePasFoto } from "@/tools/PasFoto/logics";

export type ToolState = {
  upscaler: ReturnType<typeof useUpscale>;
  removeBackground: ReturnType<typeof useRemoveBackground>;
  transcriber: ReturnType<typeof useTranscribe>;
  pasFoto: ReturnType<typeof usePasFoto>;
};

export function Layout() {
  // State tool disimpan di sini, bukan di halamannya, supaya gambar, hasil,
  // dan proses yang berjalan tidak hilang saat pindah halaman.
  const state: ToolState = {
    upscaler: useUpscale(),
    removeBackground: useRemoveBackground(),
    transcriber: useTranscribe(),
    pasFoto: usePasFoto(),
  };

  const { pathname } = useLocation();
  const tool = [...TOOLS, SETTINGS].find((t) => t.path === pathname);

  return (
    <div className="flex min-h-screen">
      <main className="min-w-0 flex-1 p-6">
        <Breadcrumb
          className={cn(
            "mx-auto mb-4 w-full max-w-xl",
            // Sejajar dengan kartu tool yang melebar di jendela besar.
            tool && tool !== SETTINGS && "lg:max-w-6xl",
          )}
        >
          <BreadcrumbList>
            <BreadcrumbItem>
              {tool ? (
                <BreadcrumbLink asChild>
                  <Link to="/">Beranda</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>Beranda</BreadcrumbPage>
              )}
            </BreadcrumbItem>
            {tool && (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{tool.label}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            )}
          </BreadcrumbList>
        </Breadcrumb>

        <Outlet context={state} />
      </main>
      {tool && <ToolSidebar />}
    </div>
  );
}
