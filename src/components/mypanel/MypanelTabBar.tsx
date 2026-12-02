"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Heart,
  LayoutGrid,
  ListVideo,
  LogOut,
  MoreHorizontal,
  SquareKanban,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import s from "./MypanelTabBar.module.css";

/**
 * /mypanel altındaki tüm sayfalar için telefonda görünen, iOS tarzı alt
 * sekme çubuğu. Ana ekrana eklenen "Bugün" uygulamasından diğer panel
 * sayfalarına geçmeyi sağlar; manifest'in scope'u /mypanel/ olduğu için bu
 * geçişler uygulamanın içinde kalır. Masaüstünde (md ve üstü) gizlidir.
 */

interface Tab {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (path: string) => boolean;
}

const TABS: Tab[] = [
  { href: "/mypanel/bugun", label: "Bugün", icon: CalendarCheck, match: (p) => p === "/mypanel/bugun" },
  { href: "/mypanel/calismaprogram", label: "Özet", icon: LayoutGrid, match: (p) => p === "/mypanel/calismaprogram" },
  {
    href: "/mypanel/calismaprogram/program",
    label: "Program",
    icon: CalendarDays,
    match: (p) => p.startsWith("/mypanel/calismaprogram/program"),
  },
  {
    href: "/mypanel/calismaprogram/takvim",
    label: "Takvim",
    icon: CalendarClock,
    match: (p) => p.startsWith("/mypanel/calismaprogram/takvim"),
  },
];

interface MoreItem {
  href: string;
  label: string;
  icon: LucideIcon;
  tint: string;
}

const MORE: MoreItem[] = [
  { href: "/mypanel/calismaprogram/playlistler", label: "Playlistler", icon: ListVideo, tint: "#ff9500" },
  { href: "/mypanel/yagmurumprofugececek", label: "Yağmur'un Programı", icon: Heart, tint: "#ff2d55" },
  { href: "/mypanel", label: "Tüm Panel", icon: SquareKanban, tint: "#8e8e93" },
];


export function MypanelTabBar() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);

  // Sayfa değişince "Daha fazla" sayfası kapansın.
  useEffect(() => setMoreOpen(false), [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMoreOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moreOpen]);

  const moreActive = MORE.some((m) => (m.href === "/mypanel" ? pathname === "/mypanel" : pathname.startsWith(m.href)));
  const adaptive = pathname === "/mypanel/bugun";

  // Dokunur dokunmaz cam mercek hedef sekmeye kaysın; sayfa yüklenmesini
  // beklemeyelim. Yol değişince (ya da dokunma iptal olunca) bırakılır.
  const [pressedHref, setPressedHref] = useState<string | null>(null);
  useEffect(() => setPressedHref(null), [pathname]);

  // Sekmelerin sayfalarını baştan önceden yükle: geçiş anında olsun.
  useEffect(() => {
    for (const tab of TABS) router.prefetch(tab.href);
    for (const item of MORE) router.prefetch(item.href);
  }, [router]);

  const routeIndex = TABS.findIndex((tab) => tab.match(pathname));
  const pressedIndex = pressedHref ? TABS.findIndex((tab) => tab.href === pressedHref) : -1;
  const activeIndex =
    pressedIndex >= 0 ? pressedIndex : moreOpen || moreActive ? TABS.length : routeIndex >= 0 ? routeIndex : -1;

  async function logout() {
    await fetch("/api/mypanel/logout", { method: "POST" }).catch(() => {});
    router.replace("/mypanel/giris");
    router.refresh();
  }

  function onSheetDragEnd(_: unknown, info: PanInfo) {
    // Aşağı fırlatma ya da yeterince çekme: kapat (hız da hesaba katılır).
    if (info.offset.y + info.velocity.y * 0.2 > 120) setMoreOpen(false);
  }

  return (
    <div className={cn(s.bar, adaptive && s.adaptive, "md:hidden")}>
      {/* yüzen çubuğun altında kalan içerik için boşluk */}
      <div aria-hidden className="h-[calc(62px+12px+max(env(safe-area-inset-bottom),12px))]" />

      <nav
        aria-label="Panel menüsü"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(env(safe-area-inset-bottom),12px)]"
      >
        <div className={cn(s.glass, "pointer-events-auto relative mx-auto h-[62px] max-w-md rounded-full p-1")}>
          {/* Seçili sekmenin altındaki cam mercek: yaylı, kesilebilir hareket. */}
          {activeIndex >= 0 && (
            <motion.span
              aria-hidden
              className={cn(s.lens, "absolute top-1 bottom-1 left-1 rounded-full")}
              style={{ width: "calc((100% - 8px) / 5)" }}
              initial={false}
              animate={{ x: `${activeIndex * 100}%` }}
              transition={{ type: "spring", bounce: 0.18, duration: 0.38 }}
            />
          )}
          <ul className="relative grid h-full grid-cols-5">
            {TABS.map((tab, index) => {
              const active = index === activeIndex;
              const Icon = tab.icon;
              return (
                <li key={tab.href} className="min-w-0">
                  <Link
                    href={tab.href}
                    prefetch
                    aria-current={tab.match(pathname) ? "page" : undefined}
                    onPointerDown={() => setPressedHref(tab.href)}
                    onPointerCancel={() => setPressedHref(null)}
                    className={cn(s.tab, "flex h-full flex-col items-center justify-center gap-0.5 rounded-full")}
                    style={{ color: active ? "var(--tb-active)" : "var(--tb-ink)" }}
                  >
                    <Icon className="size-[23px]" strokeWidth={active ? 2.3 : 1.9} aria-hidden />
                    <span className="max-w-full truncate px-0.5 text-[10px] font-semibold tracking-[0.01em]">{tab.label}</span>
                  </Link>
                </li>
              );
            })}
            <li className="min-w-0">
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={moreOpen}
                className={cn(s.tab, "flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-full")}
                style={{ color: activeIndex === TABS.length ? "var(--tb-active)" : "var(--tb-ink)" }}
              >
                <MoreHorizontal className="size-[23px]" strokeWidth={activeIndex === TABS.length ? 2.3 : 1.9} aria-hidden />
                <span className="text-[10px] font-semibold tracking-[0.01em]">Daha Fazla</span>
              </button>
            </li>
          </ul>
        </div>
      </nav>

      <AnimatePresence>
        {moreOpen ? (
          <>
            <motion.div
              key="scrim"
              className="fixed inset-0 z-50 bg-black/35"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMoreOpen(false)}
            />
            {/* Sekme çubuğundan yükselir, aynı yoldan aşağı iner. */}
            <motion.div
              key="sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Daha fazla"
              className="fixed inset-x-2 bottom-[max(env(safe-area-inset-bottom),8px)] z-50 rounded-[32px] pb-4 shadow-[0_10px_50px_-12px_rgba(0,0,0,0.4)]"
              style={{ background: "var(--tb-sheet)", color: "var(--tb-label)" }}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.3 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.08, bottom: 1 }}
              onDragEnd={onSheetDragEnd}
            >
              <div className="flex justify-center pt-2 pb-1">
                <span className="h-[5px] w-9 rounded-full" style={{ background: "var(--tb-sep)" }} />
              </div>
              <div className="mx-auto max-w-xl px-4">
                <h2 className="px-1 pt-1 pb-3 text-[20px] font-bold tracking-[-0.02em]">Daha Fazla</h2>
                <ul className="overflow-hidden rounded-[12px]" style={{ background: "var(--tb-card)" }}>
                  {MORE.map((item, i) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link href={item.href} className={cn(s.row, "flex min-h-[48px] items-center gap-3 pl-3.5")}>
                          <span
                            className="flex size-[29px] shrink-0 items-center justify-center rounded-[7px] text-white"
                            style={{ background: item.tint }}
                          >
                            <Icon className="size-[17px]" strokeWidth={2.2} aria-hidden />
                          </span>
                          <span
                            className="flex min-h-[48px] flex-1 items-center justify-between pr-3 text-[17px]"
                            style={i > 0 ? { boxShadow: "inset 0 0.5px 0 var(--tb-sep)" } : undefined}
                          >
                            {item.label}
                            <ChevronRight className="size-4" style={{ color: "var(--tb-ink)" }} strokeWidth={2.4} aria-hidden />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  onClick={logout}
                  className={cn(s.row, "mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] text-[17px]")}
                  style={{ background: "var(--tb-card)", color: "var(--tb-red)" }}
                >
                  <LogOut className="size-[18px]" aria-hidden />
                  Çıkış Yap
                </button>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
