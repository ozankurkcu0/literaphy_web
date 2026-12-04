"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type AnimationPlaybackControls,
} from "motion/react";
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Loader2, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { TIMELINE_TYPE_META, dateToIso, jsDayToWeekday, todayIso } from "@/lib/calisma-program-meta";
import { SCHEDULE_EVENT_TYPES, WEEKDAYS, type ScheduleEventType, type TimelineKind } from "@/lib/calisma-program-constants";
import type { ClassScheduleEntry, ScheduleEvent } from "@/lib/google-sheets";
import s from "./DayPlanner.module.css";

/**
 * /mypanel/bugun — telefonda "ana ekrana ekle" ile uygulama gibi açılan
 * günlük planlayıcı. Ayrı bir veri deposu yok: Çalışma Programı'nın
 * etkinlikleri (/api/calisma-program/etkinlikler) yapılacaklar listesi,
 * ders programı (/api/calisma-program/ders-programi) ise o günün sabit
 * akışı olarak gösterilir.
 *
 * Etkileşim Apple'ın "Designing Fluid Interfaces" ilkelerini izler: gün
 * sayfası parmağı 1:1 takip eder, bırakınca hız korunarak (momentum
 * projeksiyonu) yaya yerleşir, animasyon her an tekrar yakalanabilir; silme
 * gibi hatalar onay penceresi yerine "Geri Al" ile telafi edilir.
 */

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const LETTERS = ["P", "S", "Ç", "P", "C", "C", "P"];

// iOS sistem renkleri — panelin tip renkleriyle aynı anlamı taşır.
const KIND_COLOR: Record<TimelineKind, string> = {
  Ders: "#0a84ff",
  Sınav: "#ff3b30",
  Quiz: "#34c759",
  Spor: "#ff9500",
  Toplantı: "#af52de",
  Diğer: "#ff2d55",
};

const SPRING = { type: "spring", bounce: 0, duration: 0.35 } as const;
const UNDO_MS = 4500;

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}
function shiftIso(iso: string, days: number): string {
  const date = parseIso(iso);
  date.setDate(date.getDate() + days);
  return dateToIso(date);
}
function mondayOf(iso: string): string {
  const jsDay = parseIso(iso).getDay();
  return shiftIso(iso, jsDay === 0 ? -6 : 1 - jsDay);
}
const byTime = (a: string, b: string) => (a || "99:99").localeCompare(b || "99:99");

// Apple'ın momentum projeksiyonu (Designing Fluid Interfaces örnek kodu).
function project(velocity: number, rate = 0.998) {
  return ((velocity / 1000) * rate) / (1 - rate);
}

// iPhone uygulamasında (mobile/ klasöründeki Capacitor kabuğu) yerel
// titreşim motoru kullanılır; tarayıcıda destekleniyorsa Vibration API.
interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  Plugins?: { Haptics?: { impact?: (opts: { style: "LIGHT" | "MEDIUM" | "HEAVY" }) => Promise<void> } };
}
function hapticTap() {
  const cap = (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
  if (cap?.isNativePlatform?.() && cap.Plugins?.Haptics?.impact) {
    void cap.Plugins.Haptics.impact({ style: "LIGHT" }).catch(() => {});
    return;
  }
  navigator.vibrate?.(8);
}

type LoadState = "loading" | "ready" | "unconfigured" | "error";
interface Toast {
  id: number;
  text: string;
  undo?: () => void;
}

export function DayPlanner() {
  const reduceMotion = useReducedMotion();
  const [selected, setSelected] = useState<string>(() => todayIso());
  const [today, setToday] = useState<string>(() => todayIso());
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [classes, setClasses] = useState<ClassScheduleEntry[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadMessage, setLoadMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [type, setType] = useState<ScheduleEventType>("Diğer");
  const [composerOpen, setComposerOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const pendingDeletes = useRef<Map<string, number>>(new Map());

  // ---- veri ---------------------------------------------------------------
  const fetchAll = useCallback(async () => {
    try {
      const [eventsRes, classesRes] = await Promise.all([
        fetch("/api/calisma-program/etkinlikler", { cache: "no-store" }),
        fetch("/api/calisma-program/ders-programi", { cache: "no-store" }),
      ]);
      const eventsData = await eventsRes.json();
      const classesData = await classesRes.json().catch(() => ({}));
      if (!eventsRes.ok) {
        setLoadState((st) => (st === "ready" ? st : "error"));
        setLoadMessage(eventsData.error ?? "Veriler alınamadı.");
        return;
      }
      if (eventsData.configured === false) {
        setLoadState("unconfigured");
        setLoadMessage(eventsData.error ?? null);
        return;
      }
      const pending = pendingDeletes.current;
      setEvents(((eventsData.events ?? []) as ScheduleEvent[]).filter((e) => !pending.has(e.eventId)));
      setClasses(classesRes.ok && Array.isArray(classesData.entries) ? classesData.entries : []);
      setLoadState("ready");
    } catch {
      setLoadState((st) => (st === "ready" ? st : "error"));
      setLoadMessage("Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.");
    }
  }, []);

  const sendDelete = useCallback((id: string) => {
    const timer = pendingDeletes.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    pendingDeletes.current.delete(id);
    return fetch(`/api/calisma-program/etkinlikler/${encodeURIComponent(id)}`, { method: "DELETE", keepalive: true });
  }, []);

  useEffect(() => {
    fetchAll();
    const flushDeletes = () => {
      for (const id of [...pendingDeletes.current.keys()]) void sendDelete(id);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushDeletes();
        return;
      }
      setToday(todayIso());
      fetchAll();
    };
    const onScroll = () => setScrolled(window.scrollY > 4);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flushDeletes);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flushDeletes);
      window.removeEventListener("scroll", onScroll);
    };
  }, [fetchAll, sendDelete]);

  const showToast = useCallback((text: string, undo?: () => void) => {
    setToast({ id: Date.now(), text, undo });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), UNDO_MS);
    return () => window.clearTimeout(t);
  }, [toast]);

  // ---- gün sayfası: 1:1 sürükleme, momentum, yay --------------------------
  const pagerRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const pageOpacity = useTransform(x, (v) => 1 - Math.min(Math.abs(v) / 900, 0.35));
  const anim = useRef<AnimationPlaybackControls | null>(null);
  const drag = useRef<{
    id: number;
    x0: number;
    y0: number;
    base: number;
    mode: "pending" | "h" | "v";
    hist: { x: number; t: number }[];
  } | null>(null);
  const suppressClick = useRef(false);

  const goTo = useCallback(
    (target: string, velocity = 0) => {
      anim.current?.stop();
      setComposerOpen(false);
      if (target === selected) {
        anim.current = animate(x, 0, { ...SPRING, velocity });
        return;
      }
      if (reduceMotion) {
        x.set(0);
        setSelected(target);
        return;
      }
      const dir = target > selected ? 1 : -1; // ileri = sola kayar
      const width = pagerRef.current?.offsetWidth ?? 390;
      // Çıkış ve giriş aynı yoldan: sola giden sayfanın yerine yenisi sağdan gelir.
      anim.current = animate(x, -dir * width, {
        ...SPRING,
        duration: 0.28,
        velocity,
        onComplete: () => {
          setSelected(target);
          x.set(dir * width * 0.6);
          anim.current = animate(x, 0, SPRING);
        },
      });
    },
    [reduceMotion, selected, x],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest("input, select, textarea")) return;
      if (e.key === "ArrowLeft") goTo(shiftIso(selected, -1));
      if (e.key === "ArrowRight") goTo(shiftIso(selected, 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, selected]);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest("input, select, textarea")) return;
    anim.current?.stop(); // yakalanan sayfa, ekrandaki yerinden devam eder
    drag.current = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      base: x.get(),
      mode: "pending",
      hist: [{ x: e.clientX, t: e.timeStamp }],
    };
  }
  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (d.mode === "pending") {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        // Yön belli oldu: buradan itibaren parmakla 1:1, sıçramadan.
        d.mode = "h";
        d.x0 = e.clientX;
        d.hist = [{ x: e.clientX, t: e.timeStamp }];
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (Math.abs(dy) > 10) {
        d.mode = "v";
      }
      return;
    }
    if (d.mode !== "h") return;
    x.set(d.base + (e.clientX - d.x0));
    d.hist.push({ x: e.clientX, t: e.timeStamp });
    if (d.hist.length > 6) d.hist.shift();
  }
  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    if (d.mode !== "h") {
      if (x.get() !== 0) anim.current = animate(x, 0, SPRING);
      return;
    }
    suppressClick.current = true;
    window.setTimeout(() => (suppressClick.current = false), 0);
    const first = d.hist[0];
    const last = d.hist[d.hist.length - 1];
    const dt = first && last ? Math.max(last.t - first.t, 1) : 1;
    const velocity = first && last ? ((last.x - first.x) / dt) * 1000 : 0;
    const width = pagerRef.current?.offsetWidth ?? 390;
    const projected = x.get() + project(velocity);
    if (Math.abs(projected) > width * 0.33) goTo(shiftIso(selected, projected < 0 ? 1 : -1), velocity);
    else anim.current = animate(x, 0, { ...SPRING, velocity });
  }
  function onClickCapture(e: ReactMouseEvent) {
    if (suppressClick.current) {
      suppressClick.current = false;
      e.stopPropagation();
      e.preventDefault();
    }
  }

  // ---- türetilen görünüm --------------------------------------------------
  const date = parseIso(selected);
  const weekday = jsDayToWeekday(date.getDay());
  const relLabel =
    selected === today ? "Bugün" : selected === shiftIso(today, 1) ? "Yarın" : selected === shiftIso(today, -1) ? "Dün" : null;

  const dayEvents = useMemo(
    () => events.filter((e) => e.date === selected).sort((a, b) => byTime(a.startTime, b.startTime)),
    [events, selected],
  );
  const openEvents = dayEvents.filter((e) => !e.done);
  const doneEvents = dayEvents.filter((e) => e.done);
  const dayClasses = useMemo(
    () => classes.filter((c) => c.weekday === weekday).sort((a, b) => byTime(a.startTime, b.startTime)),
    [classes, weekday],
  );

  const weekStart = mondayOf(selected);
  const week = useMemo(
    () =>
      WEEKDAYS.map((_, i) => {
        const iso = shiftIso(weekStart, i);
        const list = events.filter((e) => e.date === iso);
        return { iso, letter: LETTERS[i] ?? "", day: parseIso(iso).getDate(), open: list.filter((e) => !e.done).length, total: list.length };
      }),
    [events, weekStart],
  );

  // ---- işlemler -----------------------------------------------------------
  async function handleAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || adding) return;
    setAdding(true);
    try {
      const res = await fetch("/api/calisma-program/etkinlikler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selected, startTime: time, type, title: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? "Eklenemedi.");
        return;
      }
      setEvents((prev) => [...prev, data.event as ScheduleEvent]);
      setTitle("");
      setTime("");
      inputRef.current?.focus();
    } catch {
      showToast("Eklenemedi, bağlantını kontrol et.");
    } finally {
      setAdding(false);
    }
  }

  async function patchEvent(id: string, patch: Partial<ScheduleEvent>): Promise<boolean> {
    let before: ScheduleEvent | undefined;
    setEvents((prev) =>
      prev.map((e) => {
        if (e.eventId !== id) return e;
        before = e;
        return { ...e, ...patch };
      }),
    );
    try {
      const res = await fetch(`/api/calisma-program/etkinlikler/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) return true;
      const data = await res.json().catch(() => ({}));
      showToast(data.error ?? "Kaydedilemedi.");
    } catch {
      showToast("Kaydedilemedi, bağlantını kontrol et.");
    }
    if (before) {
      const restore = before;
      setEvents((prev) => prev.map((e) => (e.eventId === id ? restore : e)));
    }
    return false;
  }

  function toggleDone(item: ScheduleEvent) {
    if (!item.done) hapticTap();
    void patchEvent(item.eventId, { done: !item.done });
  }

  async function moveToNextDay(item: ScheduleEvent) {
    const from = item.date;
    const to = shiftIso(from, 1);
    if (await patchEvent(item.eventId, { date: to })) {
      const d = parseIso(to);
      showToast(`${d.getDate()} ${MONTHS[d.getMonth()]} gününe taşındı`, () => void patchEvent(item.eventId, { date: from }));
    }
  }

  function deleteEvent(item: ScheduleEvent) {
    // Onay penceresi yerine: hemen kaybolur, birkaç saniye "Geri Al" şansı
    // vardır; süre dolunca (ya da uygulama arka plana geçince) silinir.
    setEvents((prev) => prev.filter((e) => e.eventId !== item.eventId));
    const timer = window.setTimeout(() => {
      sendDelete(item.eventId)
        .then((res) => {
          if (!res.ok) throw new Error("delete failed");
        })
        .catch(() => {
          setEvents((prev) => [...prev, item]);
          showToast("Silinemedi, geri getirildi.");
        });
    }, UNDO_MS);
    pendingDeletes.current.set(item.eventId, timer);
    showToast("İş silindi", () => {
      window.clearTimeout(timer);
      pendingDeletes.current.delete(item.eventId);
      setEvents((prev) => [...prev, item]);
    });
  }

  const total = dayEvents.length;
  const pct = total ? doneEvents.length / total : 0;
  const ringC = 2 * Math.PI * 22;
  const ready = loadState === "ready";

  return (
    <div className={s.root}>
      {/* yarı saydam üst çubuk: içerik altından kayar */}
      <header className={cn(s.bar, scrolled && s.barScrolled, "sticky top-0 z-20 pt-[env(safe-area-inset-top)]")}>
        <div className="mx-auto max-w-xl px-2">
          <div className="flex h-11 items-center justify-between">
            <Link
              href="/mypanel/calismaprogram"
              className={cn(s.pressFade, "flex h-11 items-center pr-3 pl-1 text-[17px] text-[var(--ios-blue)]")}
            >
              <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden />
              Panel
            </Link>
            <span className="text-[15px] font-semibold tracking-[-0.01em] tabular-nums">
              {MONTHS[date.getMonth()]} {date.getFullYear()}
            </span>
            <button
              type="button"
              onClick={() => goTo(today)}
              className={cn(
                s.pressFade,
                "h-11 px-3 text-[17px] text-[var(--ios-blue)] transition-opacity",
                selected === today && "pointer-events-none opacity-0",
              )}
              tabIndex={selected === today ? -1 : 0}
            >
              Bugün
            </button>
          </div>

          {/* hafta şeridi (Takvim uygulaması gibi) */}
          <div className="flex items-center pb-2">
            <button
              type="button"
              aria-label="Önceki hafta"
              onClick={() => goTo(shiftIso(selected, -7))}
              className={cn(s.pressFade, "flex h-14 w-7 shrink-0 items-center justify-center text-[var(--ios-label3)]")}
            >
              <ChevronLeft className="size-4" strokeWidth={2.6} />
            </button>
            <div className="grid min-w-0 flex-1 grid-cols-7">
              {week.map((d) => {
                const isSel = d.iso === selected;
                const isToday = d.iso === today;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => goTo(d.iso)}
                    aria-pressed={isSel}
                    aria-label={`${d.day} ${MONTHS[parseIso(d.iso).getMonth()]}, ${d.open} açık iş`}
                    className={cn(s.press, "flex min-w-0 flex-col items-center gap-1 py-0.5")}
                  >
                    <span className="text-[11px] font-semibold text-[var(--ios-label2)]">{d.letter}</span>
                    <span
                      className={cn(
                        "relative flex size-9 items-center justify-center rounded-full text-[19px] tabular-nums",
                        isToday && !isSel && "font-semibold text-[var(--ios-red)]",
                        isSel && "font-semibold",
                      )}
                    >
                      {isSel ? (
                        <motion.span
                          layoutId="day-pill"
                          transition={SPRING}
                          className="absolute inset-0 rounded-full"
                          style={{ background: isToday ? "var(--ios-red)" : "var(--ios-label)" }}
                        />
                      ) : null}
                      <span className={cn("relative", isSel && (isToday ? "text-white" : "text-[var(--ios-bg)]"))}>{d.day}</span>
                    </span>
                    <span className="flex h-1.5 items-center">
                      {d.total ? (
                        <span
                          className="size-[5px] rounded-full"
                          style={{ background: d.open ? "var(--ios-label3)" : "var(--ios-green)" }}
                        />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-label="Sonraki hafta"
              onClick={() => goTo(shiftIso(selected, 7))}
              className={cn(s.pressFade, "flex h-14 w-7 shrink-0 items-center justify-center text-[var(--ios-label3)]")}
            >
              <ChevronRight className="size-4" strokeWidth={2.6} />
            </button>
          </div>
        </div>
      </header>

      {/* gün sayfası */}
      <div
        ref={pagerRef}
        className={cn(s.pager, "overflow-x-clip")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={onClickCapture}
      >
        <motion.main
          style={{ x, opacity: pageOpacity }}
          className="mx-auto max-w-xl px-4 pb-24 md:pb-[calc(env(safe-area-inset-bottom)+96px)]"
        >
          {/* büyük başlık */}
          <section className="flex items-end justify-between gap-3 pt-4 pb-5">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold tracking-[0.02em] text-[var(--ios-red)] uppercase">
                {relLabel ?? `${date.getDate()} ${MONTHS[date.getMonth()]}`}
              </p>
              <h1 className="mt-0.5 text-[34px] leading-[1.05] font-bold tracking-[-0.025em]">{weekday}</h1>
              <p className="mt-1 text-[15px] text-[var(--ios-label2)]">
                {date.getDate()} {MONTHS[date.getMonth()]}
                {total ? ` · ${openEvents.length ? `${openEvents.length} iş kaldı` : "hepsi bitti"}` : ""}
              </p>
            </div>
            <div className="relative size-[56px] shrink-0" role="img" aria-label={`${doneEvents.length}/${total} tamamlandı`}>
              <svg viewBox="0 0 56 56" className="size-full -rotate-90">
                <circle cx="28" cy="28" r="22" fill="none" stroke="var(--ios-ring-track)" strokeWidth="8" />
                <motion.circle
                  cx="28"
                  cy="28"
                  r="22"
                  fill="none"
                  stroke="var(--ios-green)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  initial={false}
                  animate={{ strokeDashoffset: ringC * (1 - pct), opacity: pct ? 1 : 0 }}
                  transition={SPRING}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-[12px] font-semibold tabular-nums">
                {total ? `${doneEvents.length}/${total}` : ""}
              </span>
            </div>
          </section>

          {/* ekleme */}
          <form onSubmit={handleAdd} className="overflow-hidden rounded-[12px] bg-[var(--ios-card)]">
            <label className="flex min-h-[52px] items-center gap-3 pl-3.5">
              <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-[var(--ios-blue)] text-white">
                <Plus className="size-4" strokeWidth={3} aria-hidden />
              </span>
              <input
                ref={inputRef}
                id="bugun-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onFocus={() => setComposerOpen(true)}
                placeholder="Yeni iş"
                maxLength={200}
                autoComplete="off"
                enterKeyHint="done"
                aria-label="Yapılacak iş"
                className="h-[52px] min-w-0 flex-1 bg-transparent pr-3 text-[17px] outline-none placeholder:text-[var(--ios-label3)]"
              />
            </label>
            <AnimatePresence initial={false}>
              {composerOpen || title ? (
                <motion.div
                  key="opts"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={SPRING}
                >
                  <div className="ml-[52px] border-t-[0.5px] border-[var(--ios-sep)] py-2.5 pr-3">
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tür">
                      {SCHEDULE_EVENT_TYPES.map((t) => {
                        const active = t === type;
                        return (
                          <button
                            key={t}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setType(t)}
                            className={cn(
                              s.press,
                              "flex h-8 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium",
                              active ? "text-white" : "bg-[var(--ios-fill)] text-[var(--ios-label)]",
                            )}
                            style={active ? { background: KIND_COLOR[t] } : undefined}
                          >
                            {!active ? <span className="size-2 rounded-full" style={{ background: KIND_COLOR[t] }} /> : null}
                            {TIMELINE_TYPE_META[t].label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <input
                        id="bugun-time"
                        type="time"
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                        aria-label="Saat (isteğe bağlı)"
                        className="h-9 w-[112px] min-w-0 shrink-0 rounded-[8px] bg-[var(--ios-fill)] px-2.5 text-[16px] tabular-nums outline-none"
                      />
                      <span className="flex-1 text-[13px] leading-tight text-[var(--ios-label2)]">{time ? "" : "Saat (isteğe bağlı)"}</span>
                      <button
                        type="submit"
                        disabled={!title.trim() || adding || !ready}
                        className={cn(
                          s.press,
                          "flex h-9 items-center gap-1.5 rounded-full bg-[var(--ios-blue)] px-4 text-[15px] font-semibold text-white disabled:opacity-35",
                        )}
                      >
                        {adding ? <Loader2 className="size-4 animate-spin" /> : null}
                        Ekle
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </form>

          {/* liste */}
          <h2 className="mt-7 mb-1.5 px-4 text-[13px] text-[var(--ios-label2)] uppercase">Yapılacaklar</h2>
          {loadState === "loading" ? (
            <div className="overflow-hidden rounded-[12px] bg-[var(--ios-card)]" aria-label="Yükleniyor">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex h-[52px] items-center gap-3 pl-3.5">
                  <span className="size-[22px] rounded-full bg-[var(--ios-fill)]" />
                  <span className="h-3.5 w-1/2 animate-pulse rounded bg-[var(--ios-fill)]" />
                </div>
              ))}
            </div>
          ) : loadState !== "ready" ? (
            <div className="rounded-[12px] bg-[var(--ios-card)] px-4 py-5 text-center">
              <p className="text-[17px] font-semibold">{loadState === "unconfigured" ? "Bağlantı yok" : "Yüklenemedi"}</p>
              <p className="mt-1 text-[15px] text-[var(--ios-label2)]">
                {loadMessage ?? "Google Sheets bağlantısı henüz yapılandırılmamış."}
              </p>
              {loadState === "error" ? (
                <button type="button" onClick={() => fetchAll()} className={cn(s.pressFade, "mt-3 text-[17px] text-[var(--ios-blue)]")}>
                  Tekrar Dene
                </button>
              ) : null}
            </div>
          ) : openEvents.length === 0 && doneEvents.length === 0 ? (
            <div className="rounded-[12px] bg-[var(--ios-card)] px-4 py-7 text-center">
              <p className="text-[17px] font-semibold">{selected < today ? "Kayıt yok" : "Boş bir gün"}</p>
              <p className="mt-1 text-[15px] text-[var(--ios-label2)]">
                {selected < today ? "Bu gün için bir şey planlanmamış." : "Yukarıdan ilk işini ekle."}
              </p>
            </div>
          ) : (
            <>
              {openEvents.length ? (
                <TaskList items={openEvents} onToggle={toggleDone} onMove={moveToNextDay} onDelete={deleteEvent} />
              ) : (
                <div className="rounded-[12px] bg-[var(--ios-card)] px-4 py-4 text-center text-[15px] text-[var(--ios-label2)]">
                  Hepsi tamam.
                </div>
              )}
              {doneEvents.length ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowDone((v) => !v)}
                    aria-expanded={showDone}
                    className={cn(s.pressFade, "mt-5 mb-1.5 flex items-center gap-1 px-4 text-[13px] text-[var(--ios-label2)] uppercase")}
                  >
                    Tamamlananlar ({doneEvents.length})
                    <motion.span animate={{ rotate: showDone ? 0 : -90 }} transition={SPRING} className="inline-flex">
                      <ChevronDown className="size-3.5" strokeWidth={2.6} />
                    </motion.span>
                  </button>
                  <AnimatePresence initial={false}>
                    {showDone ? (
                      <motion.div
                        key="done"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={SPRING}
                        className="overflow-hidden"
                      >
                        <TaskList items={doneEvents} onToggle={toggleDone} onMove={moveToNextDay} onDelete={deleteEvent} />
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </>
              ) : null}
            </>
          )}

          {/* o günün haftalık programı */}
          {ready && dayClasses.length > 0 ? (
            <>
              <h2 className="mt-7 mb-1.5 px-4 text-[13px] text-[var(--ios-label2)] uppercase">Her {weekday}</h2>
              <ul className="overflow-hidden rounded-[12px] bg-[var(--ios-card)]">
                {dayClasses.map((c, i) => (
                  <li key={c.entryId} className="flex min-h-[52px] items-stretch gap-3 pl-4">
                    <span className="my-2.5 w-[3px] shrink-0 rounded-full" style={{ background: KIND_COLOR[c.kind] ?? KIND_COLOR.Ders }} />
                    <div
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-4",
                        i > 0 && "border-t-[0.5px] border-[var(--ios-sep)]",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[17px]">{c.courseName}</span>
                        {c.location ? <span className="block truncate text-[13px] text-[var(--ios-label2)]">{c.location}</span> : null}
                      </span>
                      <span className="shrink-0 text-right text-[13px] leading-tight text-[var(--ios-label2)] tabular-nums">
                        {c.startTime}
                        {c.endTime ? <span className="block">{c.endTime}</span> : null}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          <p className="mt-8 text-center text-[13px] text-[var(--ios-label3)]">Günler arasında geçmek için sağa sola kaydır</p>
        </motion.main>
      </div>

      {/* geri bildirim kapsülü */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[calc(max(env(safe-area-inset-bottom),12px)+84px)] md:pb-[calc(env(safe-area-inset-bottom)+16px)]">
        <AnimatePresence>
          {toast ? (
            <motion.div
              key={toast.id}
              role="status"
              initial={{ y: 24, opacity: 0, scale: 0.96, filter: "blur(6px)" }}
              animate={{ y: 0, opacity: 1, scale: 1, filter: "blur(0px)" }}
              exit={{ y: 24, opacity: 0, scale: 0.96, filter: "blur(6px)" }}
              transition={SPRING}
              className={cn(s.toast, "pointer-events-auto flex max-w-full items-center gap-4 rounded-full py-2.5 pr-2 pl-5")}
            >
              <span className="min-w-0 truncate text-[15px] font-medium">{toast.text}</span>
              {toast.undo ? (
                <button
                  type="button"
                  onClick={() => {
                    toast.undo?.();
                    setToast(null);
                  }}
                  className={cn(s.press, "h-8 shrink-0 rounded-full bg-[var(--ios-fill)] px-3.5 text-[15px] font-semibold text-[var(--ios-blue)]")}
                >
                  Geri Al
                </button>
              ) : (
                <span className="w-2" />
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

function TaskList({
  items,
  onToggle,
  onMove,
  onDelete,
}: {
  items: ScheduleEvent[];
  onToggle: (item: ScheduleEvent) => void;
  onMove: (item: ScheduleEvent) => void;
  onDelete: (item: ScheduleEvent) => void;
}) {
  return (
    <ul className="overflow-hidden rounded-[12px] bg-[var(--ios-card)]">
      <AnimatePresence initial={false}>
        {items.map((item, i) => {
          const color = KIND_COLOR[item.type];
          return (
            <motion.li
              key={item.eventId}
              layout="position"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={SPRING}
              className="overflow-hidden"
            >
              <div className="flex min-h-[52px] items-center pl-1.5">
                <button
                  type="button"
                  onClick={() => onToggle(item)}
                  aria-label={item.done ? "Tamamlanmadı olarak işaretle" : "Tamamlandı olarak işaretle"}
                  className={cn(s.press, "flex size-11 shrink-0 items-center justify-center")}
                >
                  <span
                    className="flex size-[22px] items-center justify-center rounded-full border-[1.5px] transition-colors duration-150"
                    style={{
                      borderColor: item.done ? color : "var(--ios-label3)",
                      background: item.done ? color : "transparent",
                    }}
                  >
                    <AnimatePresence initial={false}>
                      {item.done ? (
                        <motion.span
                          key="ck"
                          initial={{ scale: 0.3, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.3, opacity: 0 }}
                          transition={{ type: "spring", bounce: 0.35, duration: 0.3 }}
                          className="inline-flex text-white"
                        >
                          <Check className="size-3.5" strokeWidth={3.5} />
                        </motion.span>
                      ) : null}
                    </AnimatePresence>
                  </span>
                </button>
                <div
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-1 self-stretch py-2 pr-1.5 pl-1",
                    i > 0 && "border-t-[0.5px] border-[var(--ios-sep)]",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-[17px] break-words", item.done && "text-[var(--ios-label2)]")}>{item.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-[var(--ios-label2)]">
                      <span style={{ color }}>{TIMELINE_TYPE_META[item.type].label}</span>
                      {item.startTime ? (
                        <span className="tabular-nums">
                          · {item.startTime}
                          {item.endTime ? `–${item.endTime}` : ""}
                        </span>
                      ) : null}
                      {item.note ? <span className="truncate">· {item.note}</span> : null}
                    </p>
                  </div>
                  {!item.done ? (
                    <button
                      type="button"
                      onClick={() => onMove(item)}
                      title="Ertesi güne taşı"
                      aria-label="Ertesi güne taşı"
                      className={cn(s.press, "flex size-10 shrink-0 items-center justify-center rounded-full text-[var(--ios-label3)]")}
                    >
                      <ArrowRight className="size-[18px]" strokeWidth={2.2} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    title="Sil"
                    aria-label="Sil"
                    className={cn(s.press, "flex size-10 shrink-0 items-center justify-center rounded-full text-[var(--ios-label3)]")}
                  >
                    <Trash2 className="size-[18px]" strokeWidth={2.2} />
                  </button>
                </div>
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
