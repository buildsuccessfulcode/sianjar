"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  Clock,
  Search,
  UserCheck,
} from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { SubmitButton } from "@/components/ui/submit-button";
import { useToast } from "@/components/ui/toast";
import type { AttendanceStatus } from "@/db/schema/enums";
import { ATTENDANCE_UI_LABELS } from "@/lib/status";
import { cn } from "@/lib/utils";
import {
  initialActionState,
  type ActionState,
} from "@/lib/validators/common";
import { saveJournalAction } from "@/app/(app)/jurnal/actions";

type UiStatus = "HADIR" | AttendanceStatus;

const statuses: UiStatus[] = [
  "HADIR",
  "SAKIT",
  "IZIN",
  "ALPA",
  "DISPENSASI",
];

const statusShort: Record<UiStatus, string> = {
  HADIR: "H",
  SAKIT: "S",
  IZIN: "I",
  ALPA: "A",
  DISPENSASI: "D",
};

const pillSelected: Record<UiStatus, string> = {
  HADIR: "border-emerald-300 bg-emerald-50 text-emerald-700",
  SAKIT: "border-sky-300 bg-sky-50 text-sky-700",
  IZIN: "border-amber-300 bg-amber-50 text-amber-700",
  ALPA: "border-rose-300 bg-rose-50 text-rose-700",
  DISPENSASI: "border-violet-300 bg-violet-50 text-violet-700",
};

const rowAccent: Record<UiStatus, string> = {
  HADIR: "border-l-transparent",
  SAKIT: "border-l-sky-300 bg-sky-50/30",
  IZIN: "border-l-amber-300 bg-amber-50/30",
  ALPA: "border-l-rose-300 bg-rose-50/30",
  DISPENSASI: "border-l-violet-300 bg-violet-50/30",
};

export function AttendanceForm({
  scheduleId,
  date,
  subjectName,
  className,
  dateLabel,
  periodText,
  hasBottomNav = false,
  material,
  activity,
  notes,
  students,
  initialAttendance,
}: {
  scheduleId: string;
  date: string;
  subjectName: string;
  className: string;
  dateLabel: string;
  periodText: string;
  hasBottomNav?: boolean;
  material?: string;
  activity?: string;
  notes?: string;
  students: { id: string; name: string; nisn: string }[];
  initialAttendance: {
    studentId: string;
    status: AttendanceStatus;
    note: string | null;
  }[];
}) {
  const [state, formAction] = useActionState(
    saveJournalAction,
    initialActionState,
  );
  const { toast } = useToast();
  const shownState = useRef<ActionState | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const bypassConfirm = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [notesOpen, setNotesOpen] = useState(Boolean(notes));

  useEffect(() => {
    if (!state.message || shownState.current === state) return;
    shownState.current = state;
    toast({
      title: "Gagal menyimpan jurnal",
      description: state.message,
      variant: "error",
    });
  }, [state, toast]);

  const [statusMap, setStatusMap] = useState<Record<string, UiStatus>>(() => {
    const map: Record<string, UiStatus> = {};
    for (const student of students) map[student.id] = "HADIR";
    for (const entry of initialAttendance) map[entry.studentId] = entry.status;
    return map;
  });
  const [noteMap, setNoteMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const entry of initialAttendance) {
      if (entry.note) map[entry.studentId] = entry.note;
    }
    return map;
  });

  const counts = statuses.reduce<Record<UiStatus, number>>(
    (acc, status) => {
      acc[status] = 0;
      return acc;
    },
    { HADIR: 0, SAKIT: 0, IZIN: 0, ALPA: 0, DISPENSASI: 0 },
  );
  for (const student of students) {
    counts[statusMap[student.id] ?? "HADIR"] += 1;
  }

  const absent = students.length - counts.HADIR;
  const query = search.trim().toLowerCase();
  const filteredStudents = query
    ? students.filter(
        (student) =>
          student.name.toLowerCase().includes(query) ||
          student.nisn.toLowerCase().includes(query),
      )
    : students;
  const summaryText = [
    `${counts.HADIR} H`,
    counts.SAKIT > 0 ? `${counts.SAKIT} S` : null,
    counts.IZIN > 0 ? `${counts.IZIN} I` : null,
    counts.ALPA > 0 ? `${counts.ALPA} A` : null,
    counts.DISPENSASI > 0 ? `${counts.DISPENSASI} D` : null,
  ]
    .filter(Boolean)
    .join(" • ");

  return (
    <form
      ref={formRef}
      action={formAction}
      className="space-y-5"
      onSubmit={(event) => {
        if (absent > 0 && !bypassConfirm.current) {
          event.preventDefault();
          setConfirmOpen(true);
        }
      }}
    >
      <input type="hidden" name="scheduleId" value={scheduleId} />
      <input type="hidden" name="date" value={date} />
      {students.map((student) => {
        const status = statusMap[student.id] ?? "HADIR";
        return (
          <span key={student.id}>
            <input type="hidden" name={`status_${student.id}`} value={status} />
            <input
              type="hidden"
              name={`note_${student.id}`}
              value={status === "HADIR" ? "" : (noteMap[student.id] ?? "")}
            />
          </span>
        );
      })}

      <div className="sticky top-[72px] z-20 -mx-4 -mt-4 mb-5 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">
              {subjectName} · {className}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span>{dateLabel}</span>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3 w-3" />
                {periodText}
              </span>
            </p>
          </div>
          <Link
            href="/dashboard"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "shrink-0",
            )}
          >
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Materi" htmlFor="material" required>
          <Textarea
            id="material"
            name="material"
            rows={2}
            placeholder="Contoh: Persamaan linear dua variabel"
            defaultValue={material}
            required
            className="min-h-[76px]"
          />
        </Field>

        <Field
          label="Aktivitas"
          htmlFor="activity"
          hint="Contoh: ceramah, diskusi kelompok, praktikum."
          required
        >
          <Textarea
            id="activity"
            name="activity"
            rows={2}
            placeholder="Diskusi kelompok"
            defaultValue={activity}
            required
            className="min-h-[76px]"
          />
        </Field>
      </div>

      <div>
        <button
          type="button"
          aria-expanded={notesOpen}
          aria-controls="journal-notes-panel"
          onClick={() => setNotesOpen((value) => !value)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform",
              notesOpen ? "rotate-180" : "rotate-0",
            )}
          />
          Tambah catatan opsional
        </button>
        <div
          id="journal-notes-panel"
          className={cn("mt-2", notesOpen ? "block" : "hidden")}
        >
          <Field label="Catatan" htmlFor="notes" hint="Opsional.">
            <Textarea
              id="notes"
              name="notes"
              placeholder="Catatan tambahan untuk pertemuan ini..."
              defaultValue={notes}
            />
          </Field>
        </div>
      </div>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.05)] sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <UserCheck className="h-4 w-4 text-indigo-600" />
              Absensi Siswa ({students.length})
            </h2>
            <p className="text-xs text-slate-500">
              Semua siswa default hadir. Ketuk H/S/I/A/D hanya untuk siswa yang
              tidak hadir.
            </p>
          </div>
          <span
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums",
              absent > 0
                ? "border-amber-200 bg-amber-50 text-amber-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-700",
            )}
          >
            {absent > 0 ? `${absent} tidak hadir` : "Semua hadir"}
          </span>
        </div>

        {students.length > 0 ? (
          <div className="relative">
            <label htmlFor="student-search" className="sr-only">
              Cari siswa
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="student-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama atau NISN siswa..."
              className="pl-9"
            />
          </div>
        ) : null}

        {absent > 0 ? (
          <p className="text-xs tabular-nums text-slate-600">
            {(["SAKIT", "IZIN", "ALPA", "DISPENSASI"] as AttendanceStatus[])
              .filter((status) => counts[status] > 0)
              .map(
                (status) =>
                  `${counts[status]} ${ATTENDANCE_UI_LABELS[status].toLowerCase()}`,
              )
              .join(" · ")}
          </p>
        ) : null}

        {students.length > 0 && filteredStudents.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500">
            Siswa dengan nama atau NISN tersebut tidak ditemukan.
          </p>
        ) : null}

        <ul className="divide-y divide-slate-100">
          {filteredStudents.map((student) => {
            const status = statusMap[student.id] ?? "HADIR";
            const index = students.findIndex((row) => row.id === student.id);
            return (
              <li
                key={student.id}
                className={cn(
                  "border-l-4 px-2 py-3 transition-colors",
                  rowAccent[status],
                )}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      <span className="mr-2 text-xs tabular-nums text-slate-400">
                        {index + 1}.
                      </span>
                      {student.name}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-slate-400">
                      {student.nisn}
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label={`Status kehadiran ${student.name}`}
                    className="grid grid-cols-5 gap-1 sm:w-64"
                  >
                    {statuses.map((option) => {
                      const selected = status === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={selected}
                          title={ATTENDANCE_UI_LABELS[option]}
                          aria-label={`${ATTENDANCE_UI_LABELS[option]} untuk ${student.name}`}
                          onClick={() =>
                            setStatusMap((current) => ({
                              ...current,
                              [student.id]: option,
                            }))
                          }
                          className={cn(
                            "flex h-11 min-w-0 items-center justify-center rounded-lg border text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
                            selected
                              ? pillSelected[option]
                              : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700",
                          )}
                        >
                          {statusShort[option]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {status !== "HADIR" ? (
                  <div className="mt-2 sm:pl-6">
                    <label
                      htmlFor={`note-${student.id}`}
                      className="sr-only"
                    >
                      Catatan untuk {student.name}
                    </label>
                    <Input
                      id={`note-${student.id}`}
                      value={noteMap[student.id] ?? ""}
                      onChange={(event) =>
                        setNoteMap((current) => ({
                          ...current,
                          [student.id]: event.target.value,
                        }))
                      }
                      placeholder="Catatan opsional (surat izin, keterangan, dll.)"
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        {students.length === 0 ? (
          <Alert variant="warning">
            Belum ada siswa aktif di kelas ini. Hubungi Admin untuk mengatur
            enrollment.
          </Alert>
        ) : null}
      </section>

      <div
        className={cn(
          "sticky z-20 -mx-4 -mb-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6",
          hasBottomNav ? "bottom-16 lg:bottom-0" : "bottom-0",
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            aria-live="polite"
            className="text-xs font-medium tabular-nums text-slate-600"
          >
            {students.length > 0 ? summaryText : "Belum ada siswa"}
          </p>
          <SubmitButton
            pendingText="Menyimpan jurnal..."
            className="w-full sm:w-auto"
          >
            Simpan Jurnal &amp; Absensi
          </SubmitButton>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Konfirmasi simpan jurnal"
        description={`Terdapat ${absent} siswa tidak hadir (${counts.SAKIT} sakit, ${counts.IZIN} izin, ${counts.ALPA} alpa, ${counts.DISPENSASI} dispensasi). Simpan jurnal sekarang?`}
        size="sm"
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setConfirmOpen(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            onClick={() => {
              setConfirmOpen(false);
              bypassConfirm.current = true;
              formRef.current?.requestSubmit();
              bypassConfirm.current = false;
            }}
          >
            Ya, simpan
          </Button>
        </div>
      </Modal>
    </form>
  );
}
