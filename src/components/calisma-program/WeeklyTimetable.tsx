"use client";

import { useState } from "react";
import { ChevronRight, MapPin, Trash2, X } from "lucide-react";
import { cardSurfaceClass, cn } from "@/lib/utils";
import { TIMELINE_TYPE_META } from "@/lib/calisma-program-meta";
import { WEEKDAYS } from "@/lib/calisma-program-constants";
import type { ClassScheduleEntry, Weekday } from "@/lib/google-sheets";

// GTÜ OBS "Ders Programı" çıktısındaki sabit periyotlarla birebir aynı —
// öğle arası (12:20-13:30) dahil, PDF çıktısıyla aynı satır yapısı.
const PERIODS = [
  { start: "08:30", end: "09:20" },
  { start: "09:30", end: "10:20" },
  { start: "10:30", end: "11:20" },
  { start: "11:30", end: "12:20" },
  { start: "13:30", end: "14:20" },
  { start: "14:30", end: "15:20" },
  { start: "15:30", end: "16:20" },
  { start: "16:30", end: "17:20" },
] as const;

function timeToMinutes(time: string): number {
  const [h = NaN, m = NaN] = time.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/** Bir periyodu tamamen kapsayan dersi bulur — PDF'teki gibi, iki periyot
 * süren bir ders her iki satırda da (aynı hücre içeriğiyle) tekrar eder. */
function findEntry(entries: ClassScheduleEntry[], day: Weekday, period: { start: string; end: string }) {
  const periodStart = timeToMinutes(period.start);
  const periodEnd = timeToMinutes(period.end);
  return entries.find(
    (entry) =>
      entry.weekday === day &&
      timeToMinutes(entry.startTime) <= periodStart &&
      timeToMinutes(entry.endTime) >= periodEnd,
  );
}

/** Sabit GTÜ periyotlarının dışına düşen kayıtlar (ör. akşam sporu gibi
 * standart ders periyoduna hiç denk gelmeyen kişisel aktiviteler) için
 * kendi saatiyle ek bir satır ekler — aksi halde tabloda hiç görünmezler. */
function buildPeriods(entries: ClassScheduleEntry[]): { start: string; end: string }[] {
  const periods: { start: string; end: string }[] = [...PERIODS];
  for (const entry of entries) {
    const coveredByExisting = periods.some(
      (period) => timeToMinutes(entry.startTime) <= timeToMinutes(period.start) && timeToMinutes(entry.endTime) >= timeToMinutes(period.end),
    );
    if (!coveredByExisting && entry.startTime && entry.endTime) {
      periods.push({ start: entry.startTime, end: entry.endTime });
    }
  }
  return periods.sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
}

export function WeeklyTimetable({
  entries,
  onEditEntry,
  onDeleteEntry,
}: {
  entries: ClassScheduleEntry[];
  onEditEntry: (entry: ClassScheduleEntry) => void;
  onDeleteEntry: (entry: ClassScheduleEntry) => void;
}) {
  const weekendHasEntries = entries.some((entry) => entry.weekday === "Cumartesi" || entry.weekday === "Pazar");
  const visibleDays = weekendHasEntries ? WEEKDAYS : WEEKDAYS.slice(0, 5);
  const periods = buildPeriods(entries);

  return (
    <>
      <MobileDayList entries={entries} onEditEntry={onEditEntry} onDeleteEntry={onDeleteEntry} />
      <div className={`${cardSurfaceClass} overflow-x-auto max-md:hidden`}>
      <table className="w-full min-w-[640px] table-fixed border-collapse text-left">
        <colgroup>
          <col className="w-16" />
          {visibleDays.map((day) => (
            <col key={day} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-hairline bg-surface">
            <th className="px-3 py-2.5 text-[11.5px] font-semibold text-foreground-muted">Saat</th>
            {visibleDays.map((day) => (
              <th key={day} className="border-l border-hairline px-3 py-2.5 text-[13px] font-semibold text-foreground">
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((period, index) => (
            <tr key={period.start} className={cn(index > 0 && "border-t border-hairline")}>
              <td className="whitespace-nowrap px-3 py-2 align-top text-[11px] text-foreground-muted">
                {period.start}
                <br />
                {period.end}
              </td>
              {visibleDays.map((day) => {
                const entry = findEntry(entries, day, period);
                const meta = entry ? TIMELINE_TYPE_META[entry.kind] : null;
                return (
                  <td key={day} className="border-l border-hairline p-1 align-top">
                    {entry && meta ? (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => onEditEntry(entry)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") onEditEntry(entry);
                        }}
                        className={cn(
                          "group relative cursor-pointer rounded-md border px-2 py-1.5 transition-[filter] hover:brightness-95",
                          meta.badge,
                        )}
                      >
                        <p className="truncate pr-4 text-[11.5px] font-semibold text-foreground">{entry.courseName}</p>
                        {entry.location && <p className="truncate text-[10.5px] text-foreground-muted">{entry.location}</p>}
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onDeleteEntry(entry);
                          }}
                          className="absolute top-0.5 right-0.5 flex size-4 items-center justify-center rounded text-foreground-muted opacity-0 transition-opacity hover:bg-black/10 hover:text-foreground group-hover:opacity-100"
                          aria-label={`${entry.courseName} kaydını sil`}
                        >
                          <X className="size-3" aria-hidden />
                        </button>
                      </div>
                    ) : (
                      <div className="min-h-[42px]" />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}

const SHORT_DAY: Record<Weekday, string> = {
  Pazartesi: "Pzt",
  Salı: "Sal",
  Çarşamba: "Çar",
  Perşembe: "Per",
  Cuma: "Cum",
  Cumartesi: "Cmt",
  Pazar: "Paz",
};

const KIND_TINT: Record<string, string> = {
  Ders: "#007aff",
  Sınav: "#ff3b30",
  Quiz: "#34c759",
  Spor: "#ff9500",
  Toplantı: "#af52de",
  Diğer: "#ff2d55",
};

function todayWeekday(): Weekday {
  // getDay(): 0 = Pazar
  const index = (new Date().getDay() + 6) % 7;
  return WEEKDAYS[index] ?? "Pazartesi";
}

/** Telefonda 7 sütunlu tablo yerine: gün seçici + o günün sıralı listesi. */
function MobileDayList({
  entries,
  onEditEntry,
  onDeleteEntry,
}: {
  entries: ClassScheduleEntry[];
  onEditEntry: (entry: ClassScheduleEntry) => void;
  onDeleteEntry: (entry: ClassScheduleEntry) => void;
}) {
  const [day, setDay] = useState<Weekday>(todayWeekday);
  const today = todayWeekday();
  const dayEntries = entries
    .filter((entry) => entry.weekday === day)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  return (
    <div className="flex flex-col gap-3 md:hidden">
      <div role="tablist" aria-label="Gün" className="grid grid-cols-7 gap-0.5 rounded-[9px] bg-[rgba(118,118,128,0.12)] p-0.5">
        {WEEKDAYS.map((weekday) => {
          const active = weekday === day;
          const count = entries.filter((entry) => entry.weekday === weekday).length;
          return (
            <button
              key={weekday}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={weekday}
              onClick={() => setDay(weekday)}
              className={cn(
                "relative flex h-[34px] flex-col items-center justify-center rounded-[7px] text-[13px] transition-[background-color,box-shadow] duration-200",
                active ? "bg-white font-semibold shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)]" : "font-medium",
                weekday === today && !active && "text-[#007aff]",
              )}
            >
              {SHORT_DAY[weekday]}
              {count > 0 && (
                <span aria-hidden className={cn("absolute bottom-[3px] size-[3px] rounded-full", active ? "bg-black/40" : "bg-black/25")} />
              )}
            </button>
          );
        })}
      </div>

      <p className="px-4 pt-2 text-[13px] text-[rgba(60,60,67,0.6)] uppercase">
        {day}
        {day === today ? " · Bugün" : ""}
      </p>

      {dayEntries.length === 0 ? (
        <div className="rounded-[12px] bg-white px-4 py-8 text-center text-[15px] text-[rgba(60,60,67,0.6)]">Bu gün için kayıt yok.</div>
      ) : (
        <ul className="overflow-hidden rounded-[12px] bg-white">
          {dayEntries.map((entry, index) => (
            <li key={entry.entryId} className="flex items-stretch pl-4">
              <button
                type="button"
                onClick={() => onEditEntry(entry)}
                className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
                style={index > 0 ? { boxShadow: "inset 0 0.5px 0 rgba(60,60,67,0.18)" } : undefined}
                aria-label={`${entry.courseName} kaydını düzenle`}
              >
                <span aria-hidden className="h-9 w-1 shrink-0 rounded-full" style={{ background: KIND_TINT[entry.kind] ?? "#8e8e93" }} />
                <span className="w-[46px] shrink-0 text-[13px] leading-[17px] tabular-nums">
                  <span className="block font-semibold">{entry.startTime}</span>
                  <span className="block text-[rgba(60,60,67,0.6)]">{entry.endTime}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] leading-[22px]">{entry.courseName}</span>
                  {(entry.location || entry.note) && (
                    <span className="flex items-center gap-1 truncate text-[13px] text-[rgba(60,60,67,0.6)]">
                      {entry.location && <MapPin className="size-3 shrink-0" aria-hidden />}
                      <span className="truncate">{[entry.location, entry.note].filter(Boolean).join(" · ")}</span>
                    </span>
                  )}
                </span>
                <ChevronRight className="size-4 shrink-0 text-[rgba(60,60,67,0.3)]" strokeWidth={2.4} aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => onDeleteEntry(entry)}
                className="flex w-12 shrink-0 items-center justify-center text-[#ff3b30]"
                style={index > 0 ? { boxShadow: "inset 0 0.5px 0 rgba(60,60,67,0.18)" } : undefined}
                aria-label={`${entry.courseName} kaydını sil`}
              >
                <Trash2 className="size-[18px]" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
