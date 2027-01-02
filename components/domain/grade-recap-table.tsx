"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  TABLE_SCROLL_CLASS,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type GradeRecapRow = {
  studentId: string;
  studentName: string;
  nisn: string;
  formativeScore: number | null;
  summativeScore: number | null;
  attendanceScore: number | null;
  finalScore: number | null;
  complete: boolean;
  missing: string[];
  finalStatus: "DRAFT" | "FINAL" | "LOCKED" | null;
  attendance: {
    totalSessions: number;
    alpa: number;
    sakit: number;
    izin: number;
    dispensasi: number;
  };
};

function scoreText(value: number | null) {
  if (value === null) return "-";
  return Number(value.toFixed(2)).toString();
}

function belowKktp(value: number | null, kktp: number | null) {
  return value !== null && kktp !== null && value < kktp;
}

const statusLabels: Record<"DRAFT" | "FINAL" | "LOCKED", string> = {
  DRAFT: "Draf",
  FINAL: "Final",
  LOCKED: "Terkunci",
};

export function GradeRecapTable({
  rows,
  kktp,
}: {
  rows: GradeRecapRow[];
  kktp: number | null;
}) {
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const incompleteCount = rows.filter((row) => !row.complete).length;
  const visibleRows = onlyIncomplete
    ? rows.filter((row) => !row.complete)
    : rows;

  if (rows.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        Belum ada siswa aktif pada kelas ini.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {incompleteCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">
            <span className="font-semibold tabular-nums text-amber-700">
              {incompleteCount}
            </span>{" "}
            siswa masih memiliki komponen/kategori belum lengkap.
          </p>
          <Button
            type="button"
            size="sm"
            variant={onlyIncomplete ? "primary" : "secondary"}
            onClick={() => setOnlyIncomplete((value) => !value)}
          >
            {onlyIncomplete
              ? "Tampilkan semua siswa"
              : `Filter siswa belum dinilai (${incompleteCount})`}
          </Button>
        </div>
      ) : null}

      {visibleRows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
          Tidak ada siswa yang belum dinilai.
        </p>
      ) : (
        <Table containerClassName={TABLE_SCROLL_CLASS}>
          <TableHeader sticky>
            <TableRow>
              <TableHead className="sticky left-0 z-20 bg-slate-50">
                Siswa
              </TableHead>
              <TableHead>Formatif</TableHead>
              <TableHead>Sumatif</TableHead>
              <TableHead>Absensi</TableHead>
              <TableHead>Nilai akhir</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Keterangan</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((row) => {
              const present = Math.max(
                row.attendance.totalSessions -
                  row.attendance.alpa -
                  row.attendance.sakit -
                  row.attendance.izin -
                  row.attendance.dispensasi,
                0,
              );
              return (
                <TableRow key={row.studentId}>
                  <TableCell className="sticky left-0 z-10 bg-white">
                    <p className="font-medium text-slate-900">
                      {row.studentName}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-slate-500">
                      {row.nisn}
                    </p>
                  </TableCell>
                  <TableCell
                    className={cn(
                      belowKktp(row.formativeScore, kktp) &&
                        "bg-rose-50/60 font-semibold text-rose-700",
                    )}
                  >
                    {scoreText(row.formativeScore)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      belowKktp(row.summativeScore, kktp) &&
                        "bg-rose-50/60 font-semibold text-rose-700",
                    )}
                  >
                    {scoreText(row.summativeScore)}
                  </TableCell>
                  <TableCell>
                    <p>{scoreText(row.attendanceScore)}</p>
                    <p className="text-xs tabular-nums text-slate-500">
                      H {present} · A {row.attendance.alpa} · S{" "}
                      {row.attendance.sakit} · I {row.attendance.izin}
                    </p>
                  </TableCell>
                  <TableCell
                    className={cn(
                      "font-semibold text-slate-900",
                      belowKktp(row.finalScore, kktp) &&
                        "bg-rose-50/60 text-rose-700",
                    )}
                  >
                    {scoreText(row.finalScore)}
                  </TableCell>
                  <TableCell>
                    {row.finalStatus ? (
                      <Badge
                        variant={
                          row.finalStatus === "LOCKED"
                            ? "danger"
                            : row.finalStatus === "FINAL"
                              ? "success"
                              : "neutral"
                        }
                      >
                        {statusLabels[row.finalStatus]}
                      </Badge>
                    ) : row.complete ? (
                      <Badge variant="success">Siap final</Badge>
                    ) : (
                      <Badge variant="warning">Belum lengkap</Badge>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[280px] text-xs text-slate-500">
                    {row.missing.length > 0 ? row.missing.join(", ") : "-"}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
