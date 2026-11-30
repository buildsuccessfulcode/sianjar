import { Badge } from "@/components/ui/badge";
import type { ScheduleRunRow } from "@/data-access/schedule-generation";
import { DAY_NAMES } from "@/db/schema/enums";
import { cn } from "@/lib/utils";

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

function periodText(start: number, end: number) {
  return start === end ? `Jam ${start}` : `Jam ${start}–${end}`;
}

function listPeriods(periods: number[]) {
  if (periods.length === 0) return "";
  const sorted = [...periods].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let previous = sorted[0];
  for (let index = 1; index <= sorted.length; index += 1) {
    const current = sorted[index];
    if (current === previous + 1) {
      previous = current;
      continue;
    }
    ranges.push(start === previous ? `${start}` : `${start}–${previous}`);
    start = current;
    previous = current;
  }
  return ranges.join(", ");
}

type DayCapacity = {
  dayOfWeek: number;
  periods: number[];
};

type DraftClass = {
  classId: string;
  classLabel: string;
  blocks: number;
  periods: number;
  dayRows: Map<number, ScheduleRunRow[]>;
};

function groupRows(rows: ScheduleRunRow[]): DraftClass[] {
  const classMap = new Map<string, DraftClass>();

  for (const row of rows) {
    const entry = classMap.get(row.classId) ?? {
      classId: row.classId,
      classLabel: row.classLabel,
      blocks: 0,
      periods: 0,
      dayRows: new Map<number, ScheduleRunRow[]>(),
    };
    entry.blocks += 1;
    entry.periods += row.periodEnd - row.periodStart + 1;
    const dayRows = entry.dayRows.get(row.dayOfWeek) ?? [];
    dayRows.push(row);
    entry.dayRows.set(row.dayOfWeek, dayRows);
    classMap.set(row.classId, entry);
  }

  for (const entry of classMap.values()) {
    for (const [day, dayRows] of entry.dayRows) {
      entry.dayRows.set(
        day,
        [...dayRows].sort(
          (a, b) => a.periodStart - b.periodStart || a.periodEnd - b.periodEnd,
        ),
      );
    }
  }

  return [...classMap.values()].sort((a, b) =>
    a.classLabel.localeCompare(b.classLabel, "id", { numeric: true }),
  );
}

export function ScheduleDraftPreview({
  rows,
  days,
}: {
  rows: ScheduleRunRow[];
  days?: DayCapacity[];
}) {
  const classes = groupRows(rows);
  const capacityDays = (days && days.length > 0 ? days : [])
    .filter((day) => day.periods.length > 0)
    .slice()
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  const hasCapacity = capacityDays.length > 0;

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {classes.map((item) => {
        const dayEntries = hasCapacity
          ? capacityDays.map((day) => ({
              dayOfWeek: day.dayOfWeek,
              periods: day.periods,
              rows: item.dayRows.get(day.dayOfWeek) ?? [],
            }))
          : [...item.dayRows.entries()]
              .sort((a, b) => a[0] - b[0])
              .map(([dayOfWeek, dayRows]) => ({
                dayOfWeek,
                periods: [] as number[],
                rows: dayRows,
              }));

        return (
          <section
            key={item.classId}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(16,24,40,0.05)]"
          >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-800">
                {item.classLabel}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="neutral">{item.blocks} blok</Badge>
                <Badge variant="primary">{item.periods} JP</Badge>
              </div>
            </header>
            <div className="space-y-3 p-4">
              {dayEntries.map((day) => {
                const filled = day.rows.reduce(
                  (total, row) => total + row.periodEnd - row.periodStart + 1,
                  0,
                );
                const missing = hasCapacity
                  ? day.periods.filter(
                      (period) =>
                        !day.rows.some(
                          (row) =>
                            period >= row.periodStart &&
                            period <= row.periodEnd,
                        ),
                    )
                  : [];
                const full = hasCapacity && missing.length === 0;

                return (
                  <div key={day.dayOfWeek} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {DAY_NAMES[day.dayOfWeek - 1]}
                      </p>
                      {hasCapacity ? (
                        <span
                          className={cn(
                            "rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
                            full
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700",
                          )}
                        >
                          {filled}/{day.periods.length} JP
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {day.rows.length} blok
                        </span>
                      )}
                    </div>
                    {missing.length > 0 ? (
                      <p className="text-[11px] font-medium text-amber-700">
                        Jam kosong: {listPeriods(missing)}
                      </p>
                    ) : null}
                    {day.rows.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400">
                        Belum ada jadwal pada hari ini.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {day.rows.map((row, index) => (
                          <li
                            key={`${row.dayOfWeek}-${row.periodStart}-${row.periodEnd}-${row.subjectId}-${index}`}
                            className={cn(
                              "flex items-start gap-3 rounded-lg border border-l-4 px-3 py-2",
                              colorFor(row.subjectName),
                            )}
                          >
                            <span className="shrink-0 rounded-md bg-white/70 px-1.5 py-0.5 text-[11px] font-semibold">
                              {periodText(row.periodStart, row.periodEnd)}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">
                                {row.subjectName}
                              </span>
                              <span className="block truncate text-xs opacity-80">
                                {row.teacherName}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
