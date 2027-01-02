"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export type MonitoringUnfilledRow = {
  id: string;
  teacherName: string;
  subjectName: string;
  className: string;
  periodStart: number;
  periodEnd: number;
};

function uniqueSorted(values: string[]) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, "id"));
}

export function MonitoringUnfilledList({
  rows,
}: {
  rows: MonitoringUnfilledRow[];
}) {
  const [classFilter, setClassFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");

  const classes = useMemo(
    () => uniqueSorted(rows.map((row) => row.className)),
    [rows],
  );
  const subjects = useMemo(
    () => uniqueSorted(rows.map((row) => row.subjectName)),
    [rows],
  );
  const teachers = useMemo(
    () => uniqueSorted(rows.map((row) => row.teacherName)),
    [rows],
  );

  const filtered = rows.filter(
    (row) =>
      (!classFilter || row.className === classFilter) &&
      (!subjectFilter || row.subjectName === subjectFilter) &&
      (!teacherFilter || row.teacherName === teacherFilter),
  );

  const hasFilter = Boolean(classFilter || subjectFilter || teacherFilter);

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="sr-only" htmlFor="monitor-filter-class">
          Filter kelas
        </label>
        <Select
          id="monitor-filter-class"
          value={classFilter}
          onChange={(event) => setClassFilter(event.target.value)}
          className="h-11 py-2 text-sm"
        >
          <option value="">Semua kelas</option>
          {classes.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
        <label className="sr-only" htmlFor="monitor-filter-subject">
          Filter mapel
        </label>
        <Select
          id="monitor-filter-subject"
          value={subjectFilter}
          onChange={(event) => setSubjectFilter(event.target.value)}
          className="h-11 py-2 text-sm"
        >
          <option value="">Semua mapel</option>
          {subjects.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
        <label className="sr-only" htmlFor="monitor-filter-teacher">
          Filter guru
        </label>
        <Select
          id="monitor-filter-teacher"
          value={teacherFilter}
          onChange={(event) => setTeacherFilter(event.target.value)}
          className="h-11 py-2 text-sm"
        >
          <option value="">Semua guru</option>
          {teachers.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Menampilkan <span className="font-semibold tabular-nums text-slate-700">{filtered.length}</span>{" "}
          dari <span className="font-semibold tabular-nums text-slate-700">{rows.length}</span> slot
        </span>
        {hasFilter ? (
          <button
            type="button"
            onClick={() => {
              setClassFilter("");
              setSubjectFilter("");
              setTeacherFilter("");
            }}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-indigo-600 hover:bg-indigo-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset filter
          </button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
          Tidak ada slot belum diisi untuk filter ini.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {filtered.map((row) => (
            <li
              key={row.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm",
              )}
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-800">
                  {row.teacherName} — {row.subjectName}
                </p>
                <p className="text-xs tabular-nums text-slate-500">
                  {row.className} · Jam {row.periodStart}–{row.periodEnd}
                </p>
              </div>
              <Badge variant="pending">Belum diisi</Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
