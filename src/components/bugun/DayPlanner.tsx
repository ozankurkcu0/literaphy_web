"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type TouchEvent } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronLeft, ChevronRight, LayoutGrid, Loader2, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { TIMELINE_TYPE_META, dateToIso, jsDayToWeekday, todayIso, WEEKDAY_SHORT } from "@/lib/calisma-program-meta";
import { SCHEDULE_EVENT_TYPES, WEEKDAYS, type ScheduleEventType } from "@/lib/calisma-program-constants";
import type { ClassScheduleEntry, ScheduleEvent } from "@/lib/google-sheets";

/**
 * /mypanel/bugun — telefonda "ana ekrana ekle" ile uygulama gibi açılan
 * günlük planlayıcı. Ayrı bir veri deposu yok: Çalışma Programı'nın
 * etkinlikleri (/api/calisma-program/etkinlikler) yapılacaklar listesi,
 * ders programı (/api/calisma-program/ders-programi) ise o günün sabit
 * akışı olarak gösterilir. Panelde eklenen her şey burada, burada eklenen
 * her şey panelde görünür.
 */

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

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

type LoadState = "loading" | "ready" | "unconfigured" | "error";

export function DayPlanner() {
  const [selected, setSelected] = useState<string>(() => todayIso());
  const [today, setToday] = useState<string>(() => todayIso());
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [classes, setClasses] = useState<ClassScheduleEntry[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [message, setMessage] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [type, setType] = useState<ScheduleEventType>("Diğer");
  const [adding, setAdding] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoadState((s) => (s === "ready" ? s : "loading"));
    try {
      const [eventsRes, classesRes] = await Promise.all([
        fetch("/api/calisma-program/etkinlikler", { cache: "no-store" }),
        fetch("/api/calisma-program/ders-programi", { cache: "no-store" }),
      ]);
      const eventsData = await eventsRes.json();
      const classesData = await classesRes.json().catch(() => ({}));

      if (!eventsRes.ok) {
        setLoadState("error");
        setMessage(eventsData.error ?? "Veriler alınamadı.");
        return;
      }
      if (eventsData.configured === false) {
        setLoadState("unconfigured");
        setMessage(eventsData.error ?? null);
        return;
      }
      setEvents(eventsData.events ?? []);
      setClasses(classesRes.ok && Array.isArray(classesData.entries) ? classesData.entries : []);
      setLoadState("ready");
    } catch {
      setLoadState((s) => (s === "ready" ? s : "error"));
      setMessage("Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.");
    }
  }, []);

  useEffect(() => {
    fetchAll();
    // Uygulamaya geri dönüldüğünde (telefonda arka plandan öne gelince)
    // hem "bugün"ü hem de verileri tazele — panelde yapılan değişiklikler
    // burada da görünsün.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      setToday(todayIso());
      fetchAll(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [fetchAll]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest("input, select, textarea")) return;
      if (e.key === "ArrowLeft") setSelected((s) => shiftIso(s, -1));
      if (e.key === "ArrowRight") setSelected((s) => shiftIso(s, 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const flash = useCallback((text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage((m) => (m === text ? null : m)), 4000);
  }, []);

  const setBusy = (id: string, on: boolean) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  // ---- türetilen görünüm --------------------------------------------------
  const date = parseIso(selected);
  const weekday = jsDayToWeekday(date.getDay());
  const relLabel =
    selected === today ? "Bugün" : selected === shiftIso(today, 1) ? "Yarın" : selected === shiftIso(today, -1) ? "Dün" : null;

  const dayEvents = useMemo(
    () =>
      events
        .filter((e) => e.date === selected)
        .sort((a, b) => (a.done !== b.done ? (a.done ? 1 : -1) : byTime(a.startTime, b.startTime))),
    [events, selected],
  );
  const dayClasses = useMemo(
    () => classes.filter((c) => c.weekday === weekday).sort((a, b) => byTime(a.startTime, b.startTime)),
    [classes, weekday],
  );
  const doneCount = dayEvents.filter((e) => e.done).length;
  const openCount = dayEvents.length - doneCount;

  const weekStart = mondayOf(selected);
  const week = useMemo(
    () =>
      WEEKDAYS.map((wd, i) => {
        const iso = shiftIso(weekStart, i);
        const list = events.filter((e) => e.date === iso);
        return { iso, wd, total: list.length, done: list.filter((e) => e.done).length, day: parseIso(iso).getDate() };
      }),
    [events, weekStart],
  );
  const weekTotal = week.reduce((s, d) => s + d.total, 0);
  const weekDone = week.reduce((s, d) => s + d.done, 0);
  const weekEnd = parseIso(shiftIso(weekStart, 6));
  const weekStartDate = parseIso(weekStart);
  const weekLabel =
    weekStartDate.getMonth() === weekEnd.getMonth()
      ? `${weekStartDate.getDate()}–${weekEnd.getDate()} ${MONTHS[weekEnd.getMonth()]}`
      : `${weekStartDate.getDate()} ${MONTHS[weekStartDate.getMonth()]} – ${weekEnd.getDate()} ${MONTHS[weekEnd.getMonth()]}`;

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
        flash(data.error ?? "Eklenemedi.");
        return;
      }
      setEvents((prev) => [...prev, data.event as ScheduleEvent]);
      setTitle("");
      setTime("");
      inputRef.current?.focus();
    } catch {
      flash("Eklenemedi, bağlantını kontrol et.");
    } finally {
      setAdding(false);
    }
  }

  async function patchEvent(item: ScheduleEvent, patch: Partial<ScheduleEvent>, okText?: string) {
    const before = events;
    setBusy(item.eventId, true);
    setEvents((prev) => prev.map((e) => (e.eventId === item.eventId ? { ...e, ...patch } : e)));
    try {
      const res = await fetch(`/api/calisma-program/etkinlikler/${encodeURIComponent(item.eventId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setEvents(before);
        flash(data.error ?? "Kaydedilemedi.");
        return;
      }
      if (okText) flash(okText);
    } catch {
      setEvents(before);
      flash("Kaydedilemedi, bağlantını kontrol et.");
    } finally {
      setBusy(item.eventId, false);
    }
  }

  async function deleteEvent(item: ScheduleEvent) {
    const before = events;
    setConfirmDelete(null);
    setBusy(item.eventId, true);
    setEvents((prev) => prev.filter((e) => e.eventId !== item.eventId));
    try {
      const res = await fetch(`/api/calisma-program/etkinlikler/${encodeURIComponent(item.eventId)}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setEvents(before);
        flash(data.error ?? "Silinemedi.");
      }
    } catch {
      setEvents(before);
      flash("Silinemedi, bağlantını kontrol et.");
    } finally {
      setBusy(item.eventId, false);
    }
  }

  function onTouchStart(e: TouchEvent) {
    if ((e.target as HTMLElement).closest("input, select, button")) return;
    const t = e.touches[0];
    if (t) touchStart.current = { x: t.clientX, y: t.clientY };
  }
  function onTouchEnd(e: TouchEvent) {
    const start = touchStart.current;
    touchStart.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) setSelected((s) => shiftIso(s, dx < 0 ? 1 : -1));
  }

  const ringPct = dayEvents.length ? doneCount / dayEvents.length : 0;
  const ringC = 2 * Math.PI * 26;

  return (
    <div
      className="min-h-[100dvh] bg-base pb-[calc(env(safe-area-inset-bottom)+32px)] text-foreground"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* üst bar */}
      <header className="sticky top-0 z-10 border-b border-hairline bg-base/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4 py-3">
          <Link
            href="/mypanel/calismaprogram"
            className="flex h-10 items-center gap-1.5 rounded-md px-2 text-[14px] text-foreground-muted hover:bg-surface"
          >
            <LayoutGrid className="size-4" aria-hidden />
            Panel
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Önceki gün"
              onClick={() => setSelected((s) => shiftIso(s, -1))}
              className="flex size-10 items-center justify-center rounded-md hover:bg-surface"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => setSelected(today)}
              disabled={selected === today}
              className="h-10 rounded-md px-3 text-[14px] font-medium hover:bg-surface disabled:opacity-40"
            >
              Bugün
            </button>
            <button
              type="button"
              aria-label="Sonraki gün"
              onClick={() => setSelected((s) => shiftIso(s, 1))}
              className="flex size-10 items-center justify-center rounded-md hover:bg-surface"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4">
        {/* tarih bloğu */}
        <section className="flex items-end justify-between gap-4 pt-6">
          <div className="flex items-end gap-4">
            <span className="text-[72px] leading-[0.85] font-semibold tracking-[-0.04em] tabular-nums">{date.getDate()}</span>
            <div className="pb-1">
              <p className="text-[22px] leading-tight font-semibold tracking-[-0.02em]">{weekday}</p>
              <p className="text-[14px] text-foreground-muted">
                {relLabel ? `${relLabel} · ` : ""}
                {MONTHS[date.getMonth()]} {date.getFullYear()}
              </p>
            </div>
          </div>
          <div className="relative size-16 shrink-0" aria-label={`${doneCount}/${dayEvents.length} tamamlandı`}>
            <svg viewBox="0 0 64 64" className="size-16 -rotate-90">
              <circle cx="32" cy="32" r="26" fill="none" stroke="var(--color-hairline)" strokeWidth="6" />
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="var(--color-success)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${ringC * ringPct} ${ringC}`}
                className="transition-[stroke-dasharray] duration-300"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold tabular-nums">
              {dayEvents.length ? `${doneCount}/${dayEvents.length}` : "–"}
            </span>
          </div>
        </section>

        {/* hafta şeridi */}
        <section className="mt-6" aria-label="Hafta">
          <div className="grid grid-cols-7 gap-1.5">
            {week.map((d) => {
              const isSel = d.iso === selected;
              const isToday = d.iso === today;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelected(d.iso)}
                  aria-pressed={isSel}
                  className={cn(
                    "flex min-w-0 flex-col items-center rounded-md border px-0.5 pt-2 pb-2.5 transition-colors",
                    isSel ? "border-foreground bg-foreground text-[var(--color-base)]" : "border-hairline hover:border-strong",
                  )}
                >
                  <span className={cn("text-[12px]", isSel ? "opacity-75" : "text-foreground-muted")}>
                    {WEEKDAY_SHORT[d.wd]}
                  </span>
                  <span className={cn("text-[17px] leading-tight font-semibold tabular-nums", isToday && !isSel && "text-icon-tint")}>
                    {d.day}
                  </span>
                  <span className={cn("mt-0.5 h-4 text-[11px] tabular-nums", isSel ? "opacity-80" : "text-foreground-muted")}>
                    {d.total ? `${d.done}/${d.total}` : ""}
                  </span>
                  <span className={cn("mt-1 h-1 w-3/4 overflow-hidden rounded-full", isSel ? "bg-white/25" : "bg-hairline")}>
                    <span className="block h-full bg-success" style={{ width: `${d.total ? (d.done / d.total) * 100 : 0}%` }} />
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-[13px] text-foreground-muted">
            <span>{weekLabel}</span>
            <span>{weekTotal ? `Bu hafta ${weekDone}/${weekTotal} iş bitti` : "Bu hafta henüz plan yok"}</span>
          </div>
        </section>

        {/* ekleme formu */}
        <form onSubmit={handleAdd} className="mt-6 rounded-lg border border-hairline p-3">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              id="bugun-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={selected === today ? "Bugün ne var?" : "Yeni iş…"}
              maxLength={200}
              autoComplete="off"
              aria-label="Yapılacak iş"
              className="h-12 min-w-0 flex-1 rounded-md border border-hairline bg-surface px-3 text-[16px] outline-none focus:border-accent"
            />
            <input
              id="bugun-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="Saat (isteğe bağlı)"
              className="h-12 w-[100px] shrink-0 rounded-md border border-hairline bg-surface px-2 text-[16px] outline-none focus:border-accent"
            />
            <button
              type="submit"
              aria-label="Ekle"
              disabled={!title.trim() || adding || loadState !== "ready"}
              className="flex size-12 shrink-0 items-center justify-center rounded-md bg-foreground text-[var(--color-base)] disabled:opacity-40"
            >
              {adding ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-5" strokeWidth={2.5} />}
            </button>
          </div>
          <div className="mt-2">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tür">
              {SCHEDULE_EVENT_TYPES.map((t) => {
                const meta = TIMELINE_TYPE_META[t];
                const active = t === type;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setType(t)}
                    className={cn(
                      "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[13px]",
                      active ? meta.badge : "border-hairline text-foreground-muted",
                    )}
                  >
                    <span className={cn("size-2 rounded-full", meta.dot)} />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        {message ? (
          <p role="status" className="mt-3 rounded-md bg-elevated px-3 py-2 text-[14px]">
            {message}
          </p>
        ) : null}

        {/* liste */}
        <section className="mt-6">
          <h2 className="flex items-baseline justify-between gap-2 text-[17px] font-semibold">
            Yapılacaklar
            <span className="text-[14px] font-normal text-foreground-muted">
              {dayEvents.length ? (openCount ? `${openCount} kaldı` : "Hepsi bitti") : ""}
            </span>
          </h2>

          {loadState === "loading" ? (
            <div className="mt-3 space-y-2" aria-label="Yükleniyor">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-md bg-elevated" />
              ))}
            </div>
          ) : loadState === "unconfigured" ? (
            <p className="mt-3 rounded-md border border-dashed border-hairline p-4 text-[14px] text-foreground-muted">
              {message ?? "Google Sheets bağlantısı henüz yapılandırılmamış."}
            </p>
          ) : loadState === "error" ? (
            <div className="mt-3 rounded-md border border-dashed border-hairline p-4 text-[14px]">
              <p>Veriler yüklenemedi.</p>
              <button type="button" onClick={() => fetchAll()} className="mt-2 font-medium underline">
                Tekrar dene
              </button>
            </div>
          ) : dayEvents.length === 0 ? (
            <div className="mt-3 rounded-md border border-dashed border-hairline p-5 text-center">
              <p className="text-[15px] font-medium">{selected < today ? "Bu gün için kayıt yok" : "Henüz bir şey eklenmedi"}</p>
              <p className="mt-1 text-[14px] text-foreground-muted">Yukarıdan bir iş yaz, istersen saat ve tür seç.</p>
            </div>
          ) : (
            <ul className="mt-2">
              {dayEvents.map((item) => {
                const meta = TIMELINE_TYPE_META[item.type];
                const busy = busyIds.has(item.eventId);
                const askingDelete = confirmDelete === item.eventId;
                return (
                  <li key={item.eventId} className="flex min-h-14 items-center gap-1 border-b border-hairline py-1">
                    <button
                      type="button"
                      onClick={() => patchEvent(item, { done: !item.done })}
                      disabled={busy}
                      aria-label={item.done ? "Tamamlanmadı olarak işaretle" : "Tamamlandı olarak işaretle"}
                      className="flex size-11 shrink-0 items-center justify-center"
                    >
                      <span
                        className={cn(
                          "flex size-6 items-center justify-center rounded-md border-2 transition-colors",
                          item.done ? "border-success bg-success text-white" : "border-strong",
                        )}
                      >
                        {item.done ? <Check className="size-4" strokeWidth={3} /> : null}
                      </span>
                    </button>
                    <div className="min-w-0 flex-1 py-1.5">
                      <p className={cn("text-[16px] break-words", item.done && "text-foreground-muted line-through")}>
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-foreground-muted">
                        <span className="flex items-center gap-1">
                          <span className={cn("size-1.5 rounded-full", meta.dot)} />
                          {meta.label}
                        </span>
                        {item.startTime ? (
                          <span className="tabular-nums">
                            {item.startTime}
                            {item.endTime ? `–${item.endTime}` : ""}
                          </span>
                        ) : null}
                        {item.note ? <span className="truncate">{item.note}</span> : null}
                      </p>
                    </div>
                    {askingDelete ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => deleteEvent(item)}
                          className="h-9 rounded-md bg-danger px-3 text-[13px] font-semibold text-white"
                        >
                          Sil
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(null)}
                          className="h-9 rounded-md px-2 text-[13px] text-foreground-muted"
                        >
                          Vazgeç
                        </button>
                      </div>
                    ) : (
                      <div className="flex shrink-0">
                        {!item.done ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => patchEvent(item, { date: shiftIso(selected, 1) }, "Ertesi güne taşındı.")}
                            title="Ertesi güne taşı"
                            aria-label="Ertesi güne taşı"
                            className="flex size-10 items-center justify-center rounded-md text-foreground-muted hover:bg-surface hover:text-foreground"
                          >
                            <ArrowRight className="size-[18px]" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDelete(item.eventId)}
                          title="Sil"
                          aria-label="Sil"
                          className="flex size-10 items-center justify-center rounded-md text-foreground-muted hover:bg-surface hover:text-danger"
                        >
                          <Trash2 className="size-[18px]" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* o günün ders programı */}
        {loadState === "ready" && dayClasses.length > 0 ? (
          <section className="mt-8">
            <h2 className="text-[17px] font-semibold">
              {weekday} programı
              <span className="ml-2 text-[14px] font-normal text-foreground-muted">her hafta</span>
            </h2>
            <ul className="mt-2 space-y-1.5">
              {dayClasses.map((c) => {
                const meta = TIMELINE_TYPE_META[c.kind] ?? TIMELINE_TYPE_META.Ders;
                return (
                  <li key={c.entryId} className="flex items-center gap-3 rounded-md bg-elevated px-3 py-2.5">
                    <span className="w-[88px] shrink-0 text-[13px] font-medium whitespace-nowrap tabular-nums">
                      {c.startTime}
                      {c.endTime ? `–${c.endTime}` : ""}
                    </span>
                    <span className={cn("size-2 shrink-0 rounded-full", meta.dot)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px]">{c.courseName}</span>
                      {c.location ? <span className="block truncate text-[12px] text-foreground-muted">{c.location}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <p className="mt-10 text-center text-[12px] text-foreground-faint">
          Çalışma Programı ile aynı veriler · Günler arasında kaydırarak geçebilirsin
        </p>
      </main>
    </div>
  );
}
