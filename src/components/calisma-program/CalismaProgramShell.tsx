"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarClock, CalendarDays, LayoutGrid, ListVideo, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import ios from "@/components/mypanel/IosMobile.module.css";
import { useScrolled } from "@/components/mypanel/useScrolled";

const NAV_ITEMS = [
  { label: "Bugün", href: "/mypanel/calismaprogram", icon: LayoutGrid },
  { label: "Ders Programı", href: "/mypanel/calismaprogram/program", icon: CalendarDays },
  { label: "Takvim", href: "/mypanel/calismaprogram/takvim", icon: CalendarClock },
  { label: "Playlistler", href: "/mypanel/calismaprogram/playlistler", icon: ListVideo },
];

export function CalismaProgramShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const scrolled = useScrolled();
  const current = NAV_ITEMS.find((item) =>
    item.href === "/mypanel/calismaprogram" ? pathname === item.href : pathname?.startsWith(item.href),
  );

  // Bu aracın artık kendi şifresi yok — "Çıkış" /mypanel'in ortak
  // oturumundan çıkar (bkz. /mypanel/(panel)/layout.tsx).
  async function handleLogout() {
    await fetch("/api/mypanel/logout", { method: "POST" });
    router.replace("/mypanel/giris");
    router.refresh();
  }

  return (
    <div className={cn(ios.root, "min-h-screen bg-gradient-to-br from-blue-50 via-white to-amber-50")}>
      <header className={cn(ios.bar, scrolled && ios.barScrolled, "border-b border-hairline bg-white/70 backdrop-blur-sm")}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 max-md:h-11 max-md:justify-center max-md:py-0">
          <Link href="/mypanel/calismaprogram" className="flex items-center gap-2 text-[15px] font-semibold text-foreground max-md:hidden">
            <span aria-hidden>🎓</span>
            Çalışma Programım
          </Link>
          {/* Telefonda: büyük başlık kaydırılınca çubukta beliren küçük başlık. */}
          <span className={cn(ios.barTitle, "text-[17px] font-semibold tracking-[-0.02em] md:hidden")}>
            {current?.label === "Bugün" ? "Özet" : (current?.label ?? "Çalışma Programım")}
          </span>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/mypanel/calismaprogram" ? pathname === "/mypanel/calismaprogram" : pathname?.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-medium transition-colors",
                    active ? "bg-blue-600 text-white" : "text-foreground-muted hover:bg-surface hover:text-foreground",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="ml-1 flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-medium text-foreground-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              <LogOut className="size-4" aria-hidden />
              Çıkış
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-1 pb-6 md:px-5 md:py-8">{children}</main>
    </div>
  );
}
