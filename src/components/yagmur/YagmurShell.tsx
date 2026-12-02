"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import ios from "@/components/mypanel/IosMobile.module.css";
import { useScrolled } from "@/components/mypanel/useScrolled";

export function YagmurShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const scrolled = useScrolled();

  // Bu aracın artık kendi şifresi yok — "Çıkış" /mypanel'in ortak
  // oturumundan çıkar (bkz. /mypanel/(panel)/layout.tsx).
  async function handleLogout() {
    await fetch("/api/mypanel/logout", { method: "POST" });
    router.replace("/mypanel/giris");
    router.refresh();
  }

  return (
    <div className={cn(ios.root, ios.yagmur, "min-h-screen bg-gradient-to-br from-pink-100 via-rose-50 to-purple-100")}>
      <header className={cn(ios.bar, scrolled && ios.barScrolled, "border-b border-pink-200/60 bg-white/60 backdrop-blur-sm")}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 max-md:relative max-md:h-11 max-md:justify-end max-md:px-4 max-md:py-0">
          <span className="flex items-center gap-2 text-[15px] font-semibold text-rose-900 max-md:hidden">
            <span aria-hidden>🌸</span>
            Yağmur&apos;un Programı
          </span>
          <span
            className={cn(
              ios.barTitle,
              "absolute inset-x-16 top-0 flex h-11 items-center justify-center truncate text-[17px] font-semibold tracking-[-0.02em] md:hidden",
            )}
          >
            Yağmur&apos;un Programı
          </span>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-medium text-rose-700/70 transition-colors hover:bg-white/70 hover:text-rose-900 max-md:px-0 max-md:text-[17px] max-md:font-normal max-md:text-[#ff2d55] max-md:active:opacity-50"
          >
            <LogOut className="size-4 max-md:hidden" aria-hidden />
            Çıkış
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 max-md:px-4 max-md:pt-1 max-md:pb-6">{children}</main>
    </div>
  );
}
