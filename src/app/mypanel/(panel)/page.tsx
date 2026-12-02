import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarCheck, GraduationCap, Heart } from "lucide-react";
import { MypanelLogoutButton } from "@/components/mypanel/LogoutButton";
import { cardSurfaceClass, cn } from "@/lib/utils";
import ios from "@/components/mypanel/IosMobile.module.css";

export const metadata: Metadata = {
  title: "Panel",
  robots: { index: false, follow: false },
};

const PANEL_LINKS = [
  {
    href: "/mypanel/bugun",
    label: "Bugün",
    description: "Telefon için günlük yapılacaklar ve hafta planı.",
    icon: CalendarCheck,
    tint: "#007aff",
  },
  {
    href: "/mypanel/calismaprogram",
    label: "Çalışma Programım",
    description: "Ders programı, sınav takvimi ve günlük planlayıcı.",
    icon: GraduationCap,
    tint: "#34c759",
  },
  {
    href: "/mypanel/yagmurumprofugececek",
    label: "Yağmur'un Programı",
    description: "Haftalık İngilizce çalışma programı.",
    icon: Heart,
    tint: "#ff2d55",
  },
];

export default function MypanelHubPage() {
  return (
    <div
      className={cn(
        ios.root,
        "flex min-h-screen items-center justify-center bg-base px-4 py-16 max-md:items-start max-md:pt-[calc(env(safe-area-inset-top)+20px)] max-md:pb-6",
      )}
    >
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between max-md:mb-5">
          <h1 className="text-[20px] font-semibold text-foreground max-md:text-[34px] max-md:leading-[41px] max-md:font-bold max-md:tracking-[-0.025em]">
            Panel
          </h1>
          <MypanelLogoutButton />
        </div>

        <div className="flex flex-col gap-3">
          {PANEL_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  cardSurfaceClass,
                  "group flex items-center gap-4 p-5 transition-colors hover:border-accent max-md:gap-3.5 max-md:p-4 max-md:active:opacity-60",
                )}
              >
                <span
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-elevated max-md:size-[38px] max-md:rounded-[9px] max-md:bg-[var(--tint)]"
                  style={{ "--tint": item.tint } as React.CSSProperties}
                >
                  <Icon className="size-5 text-foreground-muted max-md:text-white" aria-hidden />
                </span>
                <span className="flex-1">
                  <span className="block text-[15px] font-medium text-foreground max-md:text-[17px] max-md:font-semibold max-md:tracking-[-0.02em]">
                    {item.label}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-foreground-muted max-md:text-[15px] max-md:leading-[20px]">
                    {item.description}
                  </span>
                </span>
                <ArrowRight
                  className="size-4 shrink-0 text-foreground-muted transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
