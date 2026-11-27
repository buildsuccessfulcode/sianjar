"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Coffee, Moon, UserRound } from "lucide-react";

import type { TimeSlotKind } from "@/db/schema/enums";
import { cn } from "@/lib/utils";

const DAY_NAMES = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
] as const;

const DAY_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export type CalendarTimeSlot = {
  id: string;
  label: string;
  kind: TimeSlotKind;
  periodNumber: number | null;
  startTime: string;
  endTime: string;
};

export type CalendarDay = {
  dayOfWeek: number;
  slots: CalendarTimeSlot[];
};

export type CalendarSchedule = {
  id: string;
  dayOfWeek: number;
  periodStart: number;
  periodEnd: number;
  subjectName: string;
  className: string;
  teacherName: string;
  room: string | null;
};

const BLOCK_COLORS = [
  "border-indigo-300 bg-indigo-50 text-indigo-900",
  "border-emerald-300 bg-emerald-50 text-emerald-900",
  "border-amber-300 bg-amber-50 text-amber-900",
  "border-sky-300 bg-sky-50 text-sky-900",
  "border-rose-300 bg-rose-50 text-rose-900",
  "border-violet-300 bg-violet-50 text-violet-900",
];

function colorFor(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % BLOCK_COLORS.length;
  }
  return BLOCK_COLORS[hash];
}

function shortTime(value: string) {
  return value.slice(0, 5);
}

function periodText(start: number, end: number) {
  return start === end ? `Jam ${start}` : `Jam ${start}–${end}`;
}

export function TeachingCalendar({
  days,
  schedules,
  viewer,
  todayDay,
  filterDay,
}: {
  days: CalendarDay[];
  schedules: CalendarSchedule[];
  viewer: "teacher" | "manager";
  todayDay: number;
  filterDay?: number;
}) {
  const availableDays = useMemo(
    () => days.filter((day) => day.slots.length > 0).map((day) => day.dayOfWeek),
    [days],
  );
  const todayInList = availableDays.includes(todayDay);
  const initialDay =
    filterDay && availableDays.includes(filterDay)
      ? filterDay
      : todayInList
        ? todayDay
        : (availableDays[0] ?? 1);
  const [selectedDay, setSelectedDay] = useState(initialDay);
  const hasAnySlots = days.some((day) => day.slots.length > 0);

  if (days.length > 0 && !hasAnySlots) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Susunan jam pelajaran belum diatur, jadi kalender belum bisa
            menampilkan waktu. Atur jam pada hari aktif terlebih dahulu.
          </p>
        </div>
        <ScheduleFallback
          days={days.map((day) => day.dayOfWeek)}
          schedules={schedules}
          viewer={viewer}
        />
      </div>
    );
  }

  if (days.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Belum ada hari aktif pada semester ini. Aktifkan hari di menu Atur
            Jam &amp; Istirahat.
          </p>
        </div>
        <ScheduleFallback days={[]} schedules={schedules} viewer={viewer} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
        {days.map((day) => {
          const count = schedules.filter(
            (row) => row.dayOfWeek === day.dayOfWeek,
          ).length;
          const active = selectedDay === day.dayOfWeek;
          return (
            <button
              key={day.dayOfWeek}
              type="button"
              onClick={() => setSelectedDay(day.dayOfWeek)}
              className={cn(
                "flex min-h-11 min-w-16 shrink-0 flex-col items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-medium transition",
                active
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:text-indigo-700",
              )}
              aria-pressed={active}
            >
              <span>{DAY_SHORT[day.dayOfWeek - 1]}</span>
              <span
                className={cn(
                  "text-[10px]",
                  active ? "text-indigo-100" : "text-slate-400",
                )}
              >
                {count} jadwal
              </span>
            </button>
          );
        })}
      </div>

      <div className="space-y-3 lg:hidden">
        {days
          .filter((day) => day.dayOfWeek === selectedDay)
          .map((day) => (
            <DayRow
              key={day.dayOfWeek}
              day={day}
              schedules={schedules}
              viewer={viewer}
            />
          ))}
      </div>

      <div className="hidden space-y-3 lg:block">
        {days.map((day) => (
          <DayRow
            key={day.dayOfWeek}
            day={day}
            schedules={schedules}
            viewer={viewer}
          />
        ))}
      </div>
    </div>
  );
}

function DayRow({
  day,
  schedules,
  viewer,
}: {
  day: CalendarDay;
  schedules: CalendarSchedule[];
  viewer: "teacher" | "manager";
}) {
  const sortedSlots = useMemo(
    () =>
      [...day.slots].sort(
        (a, b) =>
          (a.periodNumber ?? 99) - (b.periodNumber ?? 99) ||
          a.startTime.localeCompare(b.startTime),
      ),
    [day.slots],
  );
  const lessonSlots = sortedSlots.filter(
    (slot) => slot.kind === "LESSON" && slot.periodNumber !== null,
  );
  const nonLessonSlots = sortedSlots.filter((slot) => slot.kind !== "LESSON");
  const periodIndex = new Map(
    lessonSlots.map((slot, index) => [slot.periodNumber as number, index]),
  );
  const daySchedules = schedules
    .filter((row) => row.dayOfWeek === day.dayOfWeek)
    .sort((a, b) => a.periodStart - b.periodStart);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(16,24,40,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-800">
            {DAY_NAMES[day.dayOfWeek - 1]}
          </h3>
          <span className="text-xs text-slate-400">
            {daySchedules.length} jadwal
          </span>
        </div>
        {nonLessonSlots.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {nonLessonSlots.map((slot) => (
              <span
                key={slot.id}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                  slot.kind === "BREAK"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-sky-100 text-sky-800",
                )}
              >
                {slot.kind === "BREAK" ? (
                  <Coffee className="h-2.5 w-2.5" />
                ) : (
                  <Moon className="h-2.5 w-2.5" />
                )}
                {shortTime(slot.startTime)} {slot.label}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {lessonSlots.length === 0 ? (
        <div className="px-4 py-5 text-sm text-slate-500">
          Belum ada jam pelajaran pada hari ini.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div
            className="min-w-[560px] p-3"
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${lessonSlots.length}, minmax(96px, 1fr))`,
              gridTemplateRows: "auto minmax(4rem, auto)",
              gap: "6px",
            }}
          >
            {lessonSlots.map((slot) => (
              <div
                key={`head-${slot.id}`}
                className="rounded-md bg-slate-50 px-2 py-1 text-center"
              >
                <p className="text-[10px] font-semibold text-slate-600">
                  Jam {slot.periodNumber}
                </p>
                <p className="text-[9px] text-slate-400">
                  {shortTime(slot.startTime)}–{shortTime(slot.endTime)}
                </p>
              </div>
            ))}

            <div
              className="pointer-events-none rounded-md border border-dashed border-slate-200 bg-slate-50/40"
              style={{
                gridColumn: `1 / span ${lessonSlots.length}`,
                gridRow: 2,
              }}
            />

            {daySchedules.map((schedule) => {
              const exactStart = periodIndex.get(schedule.periodStart);
              let resolvedStart =
                exactStart ??
                lessonSlots.findIndex(
                  (slot) =>
                    (slot.periodNumber as number) >= schedule.periodStart,
                );
              if (resolvedStart < 0) resolvedStart = 0;

              const exactEnd = periodIndex.get(schedule.periodEnd);
              let resolvedEnd = exactEnd ?? resolvedStart;
              if (exactEnd === undefined) {
                for (let index = 0; index < lessonSlots.length; index += 1) {
                  const period = lessonSlots[index].periodNumber as number;
                  if (period <= schedule.periodEnd) resolvedEnd = index;
                }
              }
              if (resolvedEnd < resolvedStart) resolvedEnd = resolvedStart;
              const span = Math.max(1, resolvedEnd - resolvedStart + 1);
              const timeText =
                viewer === "manager"
                  ? schedule.teacherName
                  : schedule.className;
              const label = [
                schedule.subjectName,
                schedule.className,
                periodText(schedule.periodStart, schedule.periodEnd),
                schedule.teacherName,
                schedule.room,
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <article
                  key={schedule.id}
                  tabIndex={0}
                  aria-label={label}
                  title={label}
                  className={cn(
                    "z-10 flex min-h-16 flex-col justify-center overflow-hidden rounded-lg border-l-4 p-2 shadow-sm ring-1 ring-black/5 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
                    colorFor(schedule.subjectName),
                  )}
                  style={{
                    gridColumn: `${resolvedStart + 1} / span ${span}`,
                    gridRow: 2,
                  }}
                >
                  <p className="line-clamp-1 text-xs font-semibold leading-tight">
                    {schedule.subjectName}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] leading-tight opacity-80">
                    {viewer === "manager" ? (
                      <UserRound className="h-2.5 w-2.5 shrink-0" />
                    ) : (
                      <CalendarDays className="h-2.5 w-2.5 shrink-0" />
                    )}
                    <span className="truncate">{timeText}</span>
                  </p>
                  <p className="truncate text-[9px] leading-tight opacity-70">
                    {periodText(schedule.periodStart, schedule.periodEnd)}
                    {schedule.room ? ` · ${schedule.room}` : ""}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function ScheduleFallback({
  days,
  schedules,
  viewer,
}: {
  days: number[];
  schedules: CalendarSchedule[];
  viewer: "teacher" | "manager";
}) {
  if (schedules.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-sm text-slate-500">
        Tidak ada jadwal pada tampilan ini.
      </div>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {days.map((day) => {
        const rows = schedules
          .filter((row) => row.dayOfWeek === day)
          .sort((a, b) => a.periodStart - b.periodStart);
        return (
          <div
            key={day}
            className="rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">
                {DAY_NAMES[day - 1]}
              </h3>
              <span className="text-xs text-slate-400">
                {rows.length} jadwal
              </span>
            </div>
            <ul className="space-y-2">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={cn(
                    "rounded-lg border-l-4 px-2.5 py-2 text-xs",
                    colorFor(row.subjectName),
                  )}
                >
                  <p className="font-semibold">{row.subjectName}</p>
                  <p className="opacity-90">{row.className}</p>
                  <p className="opacity-75">
                    {periodText(row.periodStart, row.periodEnd)}
                    {viewer === "manager" ? ` · ${row.teacherName}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
