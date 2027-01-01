import { Badge } from "@/components/ui/badge";
import type { ScheduleRunPatternRow } from "@/data-access/schedule-generation";
import { formatPattern } from "@/lib/schedule-generator/patterns";

type PatternCount = {
  pattern: string;
  sizes: number[];
  count: number;
  totalJp: number;
};

type ClassGroup = {
  classId: string;
  classLabel: string;
  rows: ScheduleRunPatternRow[];
  totalJp: number;
  totalSessions: number;
  overrideCount: number;
  uniquePatternCount: number;
  dominantPattern: string;
  patternCounts: PatternCount[];
};

function buildClassGroups(rows: ScheduleRunPatternRow[]): ClassGroup[] {
  const map = new Map<
    string,
    {
      classId: string;
      classLabel: string;
      rows: ScheduleRunPatternRow[];
    }
  >();
  for (const row of rows) {
    const group = map.get(row.classId) ?? {
      classId: row.classId,
      classLabel: row.classLabel.trim() || row.classId,
      rows: [],
    };
    group.rows.push(row);
    map.set(row.classId, group);
  }

  return [...map.values()]
    .map((group) => {
      const sortedRows = [...group.rows].sort(
        (a, b) =>
          a.subjectName.localeCompare(b.subjectName, "id") ||
          a.teacherName.localeCompare(b.teacherName, "id"),
      );
      const counts = new Map<string, PatternCount>();
      let totalSessions = 0;
      let overrideCount = 0;
      for (const row of sortedRows) {
        const pattern = formatPattern(row.sizes);
        totalSessions += row.sizes.length;
        if (row.source === "override") overrideCount += 1;
        const current = counts.get(pattern) ?? {
          pattern,
          sizes: row.sizes,
          count: 0,
          totalJp: 0,
        };
        current.count += 1;
        current.totalJp += row.weeklyPeriods;
        counts.set(pattern, current);
      }
      const patternCounts = [...counts.values()].sort(
        (a, b) =>
          b.count - a.count || b.totalJp - a.totalJp ||
          a.pattern.localeCompare(b.pattern),
      );
      return {
        ...group,
        rows: sortedRows,
        totalJp: sortedRows.reduce(
          (total, row) => total + row.weeklyPeriods,
          0,
        ),
        totalSessions,
        overrideCount,
        uniquePatternCount: patternCounts.length,
        dominantPattern: patternCounts[0]?.pattern ?? "—",
        patternCounts,
      };
    })
    .sort(
      (a, b) =>
        a.classLabel.localeCompare(b.classLabel, "id", { numeric: true }) ||
        a.classId.localeCompare(b.classId),
    );
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">
        {value}
      </p>
      {hint ? <p className="text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function SelectedPatternsAnalysis({
  rows,
}: {
  rows: ScheduleRunPatternRow[];
}) {
  if (rows.length === 0) return null;

  const classGroups = buildClassGroups(rows);
  const totalAssignments = rows.length;
  const totalJp = rows.reduce((total, row) => total + row.weeklyPeriods, 0);
  const totalSessions = rows.reduce(
    (total, row) => total + row.sizes.length,
    0,
  );
  const overrideCount = rows.filter((row) => row.source === "override").length;
  const globalCount = totalAssignments - overrideCount;
  const avgSessions = totalSessions / totalAssignments;
  const avgJpPerSession = totalJp / Math.max(1, totalSessions);

  const patternCounts = new Map<string, PatternCount>();
  for (const row of rows) {
    const pattern = formatPattern(row.sizes);
    const current = patternCounts.get(pattern) ?? {
      pattern,
      sizes: row.sizes,
      count: 0,
      totalJp: 0,
    };
    current.count += 1;
    current.totalJp += row.weeklyPeriods;
    patternCounts.set(pattern, current);
  }
  const patternRows = [...patternCounts.values()].sort(
    (a, b) =>
      b.count - a.count || b.totalJp - a.totalJp ||
      a.pattern.localeCompare(b.pattern),
  );
  const maxPatternCount = patternRows[0]?.count ?? 1;

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/50">
      <header className="border-b border-slate-200 px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Analitik Pola Sesi Terpilih
            </p>
            <p className="text-xs text-slate-500">
              Ringkasan {totalAssignments} assignment berpola pada{" "}
              {classGroups.length} kelas. Urutan pola: prioritas dari Pola Sesi
              Global atau override manual.
            </p>
          </div>
          <Badge variant="primary">{classGroups.length} kelas</Badge>
        </div>
      </header>

      <div className="space-y-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Metric
            label="Assignment"
            value={totalAssignments}
            hint={`${classGroups.length} kelas`}
          />
          <Metric
            label="Total JP"
            value={`${totalJp} JP`}
            hint={`${patternRows.length} jenis pola dipakai`}
          />
          <Metric
            label="Total pertemuan"
            value={totalSessions}
            hint={`${avgSessions.toFixed(1).replace(".", ",")} sesi / mapel`}
          />
          <Metric
            label="Rata-rata JP / sesi"
            value={avgJpPerSession.toFixed(1).replace(".", ",")}
            hint={`${patternRows[0]?.pattern ?? "—"} paling sering`}
          />
          <Metric
            label="Sumber pola"
            value={`${globalCount} global`}
            hint={overrideCount > 0 ? `${overrideCount} override` : "tanpa override"}
          />
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-800">
                Distribusi pola sesi
              </p>
              <span className="text-xs text-slate-500">
                {patternRows.length} pola
              </span>
            </div>
            <ul className="mt-3 max-h-72 space-y-3 overflow-y-auto pr-1">
              {patternRows.map((item) => (
                <li key={item.pattern}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-mono text-sm font-semibold text-slate-800">
                      {item.pattern}
                    </span>
                    <span className="text-xs text-slate-500">
                      {item.count}× · {item.totalJp} JP
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{
                        width: `${Math.max(
                          4,
                          Math.round((item.count / maxPatternCount) * 100),
                        )}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-800">
                Ringkasan per kelas
              </p>
              <span className="text-xs text-slate-500">
                {classGroups.length} kelas
              </span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr className="border-b border-slate-200">
                    <th className="pb-2 pr-3">Kelas</th>
                    <th className="pb-2 pr-3 text-right">Mapel</th>
                    <th className="pb-2 pr-3 text-right">JP</th>
                    <th className="pb-2 pr-3 text-right">Sesi</th>
                    <th className="pb-2 pr-3">Pola dominan</th>
                    <th className="pb-2 text-right">Override</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classGroups.map((group) => (
                    <tr key={group.classId}>
                      <td className="py-2 pr-3 font-medium text-slate-800">
                        {group.classLabel}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {group.rows.length}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {group.totalJp}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {group.totalSessions}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant="neutral">
                          {group.dominantPattern}
                        </Badge>
                        {group.uniquePatternCount > 1 ? (
                          <span className="ml-1.5 text-[11px] text-slate-400">
                            +{group.uniquePatternCount - 1} pola
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {group.overrideCount > 0 ? (
                          <span className="font-medium text-amber-700">
                            {group.overrideCount}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 font-semibold text-slate-800">
                    <td className="pt-2 pr-3">Total</td>
                    <td className="pt-2 pr-3 text-right tabular-nums">
                      {totalAssignments}
                    </td>
                    <td className="pt-2 pr-3 text-right tabular-nums">
                      {totalJp}
                    </td>
                    <td className="pt-2 pr-3 text-right tabular-nums">
                      {totalSessions}
                    </td>
                    <td className="pt-2 pr-3 text-xs font-normal text-slate-500">
                      {patternRows.length} pola unik
                    </td>
                    <td className="pt-2 text-right tabular-nums">
                      {overrideCount}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div>
            <p className="text-sm font-semibold text-slate-800">
              Detail per kelas
            </p>
            <p className="text-xs text-slate-500">
              Klik baris kelas untuk melihat rincian mapel, guru, JP, pola, dan
              sumber pola.
            </p>
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            {classGroups.map((group) => (
              <details
                key={group.classId}
                className="group rounded-xl border border-slate-200 bg-white open:shadow-sm"
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 marker:content-none [&::-webkit-details-marker]:hidden">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-900">
                      {group.classLabel}
                    </span>
                    <Badge variant="neutral">{group.rows.length} mapel</Badge>
                    <Badge variant="primary">{group.totalJp} JP</Badge>
                    <Badge variant="info">{group.totalSessions} sesi</Badge>
                    {group.overrideCount > 0 ? (
                      <Badge variant="warning">
                        {group.overrideCount} override
                      </Badge>
                    ) : null}
                  </div>
                  <span className="text-xs font-medium text-indigo-600 group-open:hidden">
                    Lihat rincian
                  </span>
                  <span className="hidden text-xs font-medium text-indigo-600 group-open:inline">
                    Tutup
                  </span>
                </summary>
                <div className="border-t border-slate-200 p-3">
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {group.patternCounts.map((item) => (
                      <Badge key={item.pattern} variant="neutral">
                        {item.pattern} ×{item.count}
                      </Badge>
                    ))}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[430px] text-sm">
                      <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <tr className="border-b border-slate-100">
                          <th className="pb-1.5 pr-3">Mapel</th>
                          <th className="pb-1.5 pr-3">Guru</th>
                          <th className="pb-1.5 pr-3 text-right">JP</th>
                          <th className="pb-1.5 pr-3">Pola</th>
                          <th className="pb-1.5">Sumber</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.rows.map((row) => (
                          <tr key={row.assignmentId}>
                            <td className="py-2 pr-3 font-medium text-slate-800">
                              {row.subjectName}
                            </td>
                            <td className="py-2 pr-3 text-xs text-slate-500">
                              {row.teacherName}
                            </td>
                            <td className="py-2 pr-3 text-right tabular-nums text-slate-600">
                              {row.weeklyPeriods}
                            </td>
                            <td className="py-2 pr-3">
                              <Badge
                                variant={
                                  row.source === "override"
                                    ? "warning"
                                    : "primary"
                                }
                              >
                                {formatPattern(row.sizes)}
                              </Badge>
                              <span className="ml-1.5 text-[11px] text-slate-400">
                                {row.sizes.length} sesi
                              </span>
                            </td>
                            <td className="py-2">
                              {row.source === "override" ? (
                                <Badge variant="warning">Override</Badge>
                              ) : (
                                <Badge variant="neutral">Global</Badge>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
