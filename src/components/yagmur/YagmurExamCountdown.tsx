"use client";

import { useEffect, useState } from "react";
import { CalendarHeart, Eye, X } from "lucide-react";
import { YAGMUR_EXAM } from "@/lib/yagmur-motivation";

function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - startOfToday.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

const EXAM_DATE_LABEL = new Date(`${YAGMUR_EXAM.date}T00:00:00`).toLocaleDateString("tr-TR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const HIDDEN_KEY = "yagmur-exam-countdown-hidden";

export function YagmurExamCountdown() {
  const [daysLeft, setDaysLeft] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setDaysLeft(daysUntil(YAGMUR_EXAM.date));
    try {
      setHidden(localStorage.getItem(HIDDEN_KEY) === "1");
    } catch {}
  }, []);

  function toggle(next: boolean) {
    setHidden(next);
    try {
      if (next) localStorage.setItem(HIDDEN_KEY, "1");
      else localStorage.removeItem(HIDDEN_KEY);
    } catch {}
  }

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => toggle(false)}
        className="inline-flex items-center gap-2 self-start rounded-full border border-pink-200/70 bg-pink-50 px-3 py-1.5 text-[13px] font-medium text-rose-700 transition hover:bg-pink-100"
      >
        <Eye className="size-4" aria-hidden />
        Sınav sayacını göster
      </button>
    );
  }

  return (
    <div className="relative flex items-center gap-4 rounded-2xl border border-pink-200/70 bg-gradient-to-r from-rose-100 via-pink-50 to-purple-100 px-5 py-4 shadow-sm">
      <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/70 text-rose-500">
        <CalendarHeart className="size-5" aria-hidden />
      </div>
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-rose-700/80">
          {YAGMUR_EXAM.name} · {EXAM_DATE_LABEL}
        </p>
        <p className="text-[20px] font-semibold text-rose-950">
          {daysLeft === null ? "…" : daysLeft > 0 ? `${daysLeft} gün kaldı` : daysLeft === 0 ? "Bugün! 🍀" : "Sınav geçti"}
        </p>
      </div>
      <button
        type="button"
        onClick={() => toggle(true)}
        aria-label="Sınav sayacını gizle"
        className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full text-rose-600/70 transition hover:bg-white/70 hover:text-rose-700"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
