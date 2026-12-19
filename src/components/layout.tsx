import { Link, Outlet, useLocation } from "react-router-dom";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { TOOLS } from "@/tools/list";
import { useRemoveBackground } from "@/tools/RemoveBackground/logics";
import { useUpscale } from "@/tools/Upscaler/logics";

export type ToolState = {
  upscaler: ReturnType<typeof useUpscale>;
  removeBackground: ReturnType<typeof useRemoveBackground>;
};

export function Layout() {
  // State tool disimpan di sini, bukan di halamannya, supaya gambar, hasil,
  // dan proses yang berjalan tidak hilang saat pindah halaman.
  const state: ToolState = {
    upscaler: useUpscale(),
    removeBackground: useRemoveBackground(),
  };

  const { pathname } = useLocation();
  const tool = TOOLS.find((t) => t.path === pathname);

  return (
    <main className="min-h-screen p-6">
      <Breadcrumb className="mx-auto mb-4 w-full max-w-xl">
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
  );
}
