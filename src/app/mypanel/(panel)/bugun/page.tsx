import type { Metadata, Viewport } from "next";
import { DayPlanner } from "@/components/bugun/DayPlanner";

// Kendi şifresi yok — /mypanel'in ortak dış kapısı (bkz.
// /mypanel/(panel)/layout.tsx) yeterli. Middleware, /api/calisma-program/*
// route'larının beklediği oturum çerezini bu sayfa için de basıyor.
export const metadata: Metadata = {
  title: "Bugün",
  robots: { index: false, follow: false },
  // Telefonda "Ana ekrana ekle" ile açılınca doğrudan bu sayfadan,
  // tarayıcı çubuğu olmadan başlasın.
  manifest: "/bugun.webmanifest",
  appleWebApp: { capable: true, title: "Bugün", statusBarStyle: "default" },
  icons: { apple: "/logo-icon.png" },
  // Eski iOS sürümleri için (Next yalnızca "mobile-web-app-capable" basıyor).
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  viewportFit: "cover",
};

export default function BugunPage() {
  return <DayPlanner />;
}
