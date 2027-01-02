import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Sparkles,
  Trash2,
  TriangleAlert,
  XCircle,
} from "lucide-react";

import { ScheduleDraftPreview } from "@/components/domain/schedule-draft-preview";
import { SelectedPatternsAnalysis } from "@/components/domain/selected-patterns-analysis";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/form";
import { NavigationSubmitButton } from "@/components/ui/navigation-submit-button";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  TABLE_SCROLL_CLASS,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getActiveSemester, listSemesters } from "@/data-access/master";
import {
  getGenerationReadiness,
  getScheduleGenerationError,
  getScheduleRun,
  listScheduleRuns,
} from "@/data-access/schedule-generation";
import { DAY_NAMES, SCHEDULE_RUN_STATUS_LABELS } from "@/db/schema/enums";
import { requirePagePermission } from "@/lib/dal";
import { cn } from "@/lib/utils";
import {
  cancelScheduleRunAction,
  commitScheduleRunAction,
  deleteScheduleRunAction,
  generateScheduleAction,
} from "./actions";

export const metadata: Metadata = { title: "Generate Jadwal" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const statusVariant = {
  DRAFT: "warning",
  COMMITTED: "success",
  CANCELLED: "neutral",
} as const;

export default async function GenerateSchedulePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requirePagePermission("manage:jadwal");
  const params = await searchParams;

  const [semesters, activeSemester] = await Promise.all([
    listSemesters(),
    getActiveSemester(),
  ]);
  const selectedSemester =
    semesters.find((row) => row.id === params.semesterId) ??
    semesters.find((row) => row.id === activeSemester?.id) ??
    semesters[0] ??
    null;

  const [readiness, lastGenerationError] = selectedSemester
    ? await Promise.all([
        getGenerationReadiness(selectedSemester.id),
        getScheduleGenerationError(selectedSemester.id),
      ])
    : [null, null];
  const hasUnlockedClasses =
    readiness?.classDemand.some((row) => !row.locked) ?? false;
  const runs = selectedSemester
    ? await listScheduleRuns(selectedSemester.id)
    : [];
  const selectedRunId =
    typeof params.runId === "string" ? params.runId : undefined;
  const selectedRun = selectedRunId
    ? await getScheduleRun(selectedRunId)
    : null;

  const returnTo = selectedSemester
    ? `/jadwal/generate?semesterId=${selectedSemester.id}`
    : "/jadwal/generate";
  const firstError = readiness?.warnings.find(
    (warning) => warning.level === "error",
  );
  const readinessHref = (warning: { code?: string; message: string }) => {
    if (warning.code === "NO_SESSION_PATTERN") {
      return selectedSemester
        ? `/kurikulum?academicYearId=${selectedSemester.academicYearId}#pola-sesi`
        : "/kurikulum";
    }
    if (
      warning.code === "CLASS_NOT_FULL" ||
      warning.message.toLowerCase().includes("kurikulum") ||
      warning.message.toLowerCase().includes("jp")
    ) {
      return selectedSemester
        ? `/kurikulum?academicYearId=${selectedSemester.academicYearId}`
        : "/kurikulum";
    }
    return selectedSemester
      ? `/jadwal/jam?semesterId=${selectedSemester.id}`
      : "/jadwal/jam";
  };
  const readinessLinkLabel = (warning: { code?: string; message: string }) => {
    if (warning.code === "NO_SESSION_PATTERN") return "Atur Pola Sesi Global";
    if (
      warning.code === "CLASS_NOT_FULL" ||
      warning.message.toLowerCase().includes("kurikulum") ||
      warning.message.toLowerCase().includes("jp")
    ) {
      return "Atur JP di Kurikulum Kelas";
    }
    return "Atur / salin jam pelajaran";
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Generate Jadwal"
        description="Susun pratinjau jadwal otomatis dari JP mapel, pembagian guru, hari aktif, dan jam pelajaran. Draft tidak mengubah jadwal sampai di-commit."
        actions={
          <Link
            href={
              selectedSemester
                ? `/jadwal?semesterId=${selectedSemester.id}`
                : "/jadwal"
            }
            className={buttonVariants({ variant: "secondary" })}
          >
            <CalendarClock className="h-4 w-4" />
            Lihat Jadwal
          </Link>
        }
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Semester</CardTitle>
          <CardDescription>
            Generator memakai konfigurasi semester terpilih.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            method="get"
            className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
          >
            <Field label="Semester" htmlFor="semesterId">
              <Select
                id="semesterId"
                name="semesterId"
                defaultValue={selectedSemester?.id ?? ""}
              >
                {semesters.map((semester) => (
                  <option key={semester.id} value={semester.id}>
                    {semester.name} — {semester.academicYearName}
                  </option>
                ))}
              </Select>
            </Field>
            <NavigationSubmitButton pendingText="Memuat...">
              Tampilkan
            </NavigationSubmitButton>
          </form>
        </CardContent>
      </Card>

      {lastGenerationError ? (
        <Alert variant="danger" title="Error terakhir generate">
          <p className="whitespace-pre-line">{lastGenerationError.message}</p>
          <p className="mt-2 text-xs opacity-80">
            Disimpan{" "}
            {new Date(lastGenerationError.updatedAt).toLocaleString("id-ID")}{" "}
            oleh {lastGenerationError.createdByName}
            {lastGenerationError.options
              ? ` · Opsi: batas ${lastGenerationError.options.maxConsecutive}, percobaan ${lastGenerationError.options.restarts}, waktu solver ${lastGenerationError.options.timeLimitSeconds} detik`
              : ""}
            . Pesan ini akan hilang otomatis setelah generate berhasil.
          </p>
        </Alert>
      ) : null}

      {!selectedSemester || !readiness ? (
        <Alert variant="warning">
          Belum ada semester. Buat semester terlebih dahulu di menu Tahun
          Ajaran.
        </Alert>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Readiness
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Hari aktif"
                value={readiness.activeDays.length}
                icon={<CalendarCheck2 className="h-5 w-5" />}
              />
              <StatCard
                label="Kapasitas / minggu"
                value={`${readiness.totalCapacity} JP`}
                icon={<CalendarClock className="h-5 w-5" />}
              />
              <StatCard
                label="Mapel kelas"
                value={readiness.classSubjectCount}
              />
              <StatCard
                label="Pembagian guru"
                value={readiness.assignmentCount}
              />
            </div>

            <Card>
              <CardContent className="flex flex-wrap gap-2 p-4">
                {readiness.activeDays.map((day) => (
                  <Badge
                    key={day.dayOfWeek}
                    variant={day.lessonPeriods.length > 0 ? "primary" : "warning"}
                  >
                    {DAY_NAMES[day.dayOfWeek - 1]} · {day.lessonPeriods.length} JP
                  </Badge>
                ))}
              </CardContent>
            </Card>

            {readiness.classDemand.length > 0 ? (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    Total JP Kelas vs Kapasitas /jadwal/jam
                  </CardTitle>
                  <CardDescription>
                    Total JP guru per kelas harus sama dengan total slot LESSON
                    pada hari aktif agar setiap hari terisi penuh. Kelas yang
                    sudah punya jadwal aktif dilewati dan diedit di menu Jadwal.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table containerClassName={TABLE_SCROLL_CLASS}>
                    <TableHeader sticky>
                      <TableRow>
                        <TableHead>Kelas</TableHead>
                        <TableHead>JP terbagi</TableHead>
                        <TableHead>Jadwal aktif</TableHead>
                        <TableHead>Kapasitas</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {readiness.classDemand.map((row) => (
                        <TableRow key={row.classId}>
                          <TableCell>{row.label}</TableCell>
                          <TableCell>{row.required} JP</TableCell>
                          <TableCell>
                            {row.locked ? `${row.scheduled} JP` : "—"}
                          </TableCell>
                          <TableCell>{row.capacity} JP</TableCell>
                          <TableCell>
                            {row.locked ? (
                              <Badge
                                variant={row.scheduled === row.capacity ? "info" : "warning"}
                              >
                                {row.scheduled === row.capacity
                                  ? "Sudah ada jadwal"
                                  : `Sudah ada jadwal · ${row.scheduled}/${row.capacity} JP`}
                              </Badge>
                            ) : (
                              <Badge variant={row.ok ? "success" : "danger"}>
                                {row.ok
                                  ? "Penuh"
                                  : row.required > row.capacity
                                    ? `Kelebihan ${row.required - row.capacity} JP`
                                    : `Kurang ${row.capacity - row.required} JP`}
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Checklist Readiness</CardTitle>
                <CardDescription>
                  Semua tanda ✕ harus diperbaiki agar tombol Buat Pratinjau
                  aktif. Setiap temuan memiliki tautan langsung ke halaman
                  perbaikan.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {readiness.warnings.length === 0 ? (
                  <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Konfigurasi siap. Semua hari aktif memiliki jam dan
                      pembagian JP sudah lengkap.
                    </span>
                  </div>
                ) : (
                  readiness.warnings.map((warning, index) => {
                    const isError = warning.level === "error";
                    return (
                      <div
                        key={`${warning.level}-${index}`}
                        className={cn(
                          "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
                          isError
                            ? "border-rose-200 bg-rose-50 text-rose-800"
                            : "border-amber-200 bg-amber-50 text-amber-800",
                        )}
                      >
                        {isError ? (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        ) : (
                          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p>{warning.message}</p>
                          <Link
                            href={readinessHref(warning)}
                            className="mt-1 inline-flex text-sm font-semibold underline underline-offset-2"
                          >
                            {readinessLinkLabel(warning)}
                          </Link>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4" />
                Buat Pratinjau
              </CardTitle>
              <CardDescription>
                Generator memakai algoritma greedy dengan randomized restart dan
                fallback CP-SAT. Sesi guru diusahakan tersebar ke hari berbeda.
                Hasil berupa draft yang dapat diperiksa sebelum diterapkan.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!readiness.ready ? (
                <Alert
                  variant="danger"
                  title="Generator belum siap"
                  className="mb-3"
                >
                  {firstError?.message ??
                    "Perbaiki item bertanda ✕ pada checklist readiness sebelum membuat pratinjau."}
                </Alert>
              ) : null}
              <form
                action={generateScheduleAction}
                className="grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
              >
                <input type="hidden" name="semesterId" value={selectedSemester.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <Field
                  label="Batas JP berurutan"
                  htmlFor="maxConsecutive"
                  name="maxConsecutive"
                  hint="Fallback untuk guru yang belum memiliki pola sesi."
                >
                  <Input
                    id="maxConsecutive"
                    name="maxConsecutive"
                    type="number"
                    min={1}
                    max={6}
                    defaultValue={2}
                  />
                </Field>
                <Field
                  label="Jumlah percobaan"
                  htmlFor="restarts"
                  name="restarts"
                  hint="Lebih banyak percobaan memberi hasil lebih baik."
                >
                  <Input
                    id="restarts"
                    name="restarts"
                    type="number"
                    min={1}
                    max={60}
                    defaultValue={24}
                  />
                </Field>
                <Field
                  label="Batas waktu solver (detik)"
                  htmlFor="timeLimitSeconds"
                  name="timeLimitSeconds"
                  hint="Dipakai hanya jika hasil cepat masih menyisakan slot kosong."
                >
                  <Input
                    id="timeLimitSeconds"
                    name="timeLimitSeconds"
                    type="number"
                    min={1}
                    max={120}
                    defaultValue={20}
                  />
                </Field>
                <SubmitButton
                  pendingText="Menyusun jadwal..."
                  className="sm:justify-self-end"
                  disabled={!readiness.ready || !hasUnlockedClasses}
                >
                  <Sparkles className="h-4 w-4" />
                  Buat Pratinjau
                </SubmitButton>
              </form>
              {!hasUnlockedClasses ? (
                <Alert variant="warning" className="mt-3">
                  Semua kelas sudah memiliki jadwal aktif. Edit jadwal di menu
                  Jadwal, atau hapus jadwal kelas terkait untuk generate ulang.
                </Alert>
              ) : null}
            </CardContent>
          </Card>

          {selectedRun ? (
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
                <div>
                  <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                    Pratinjau Draft
                    <Badge variant={statusVariant[selectedRun.status]}>
                      {SCHEDULE_RUN_STATUS_LABELS[selectedRun.status]}
                    </Badge>
                    {selectedRun.payload?.solver ? (
                      <Badge variant="neutral">
                        Solver: {selectedRun.payload.solver.status}
                      </Badge>
                    ) : null}
                  </CardTitle>
                  <CardDescription>
                    Dibuat oleh {selectedRun.createdByName} ·{" "}
                    {new Date(selectedRun.createdAt).toLocaleString("id-ID")}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {selectedRun.status === "DRAFT" ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 lg:flex-row lg:items-center lg:justify-between">
                    <p>
                      <span className="font-semibold">Mode Pratinjau (DRAFT)</span>{" "}
                      — Jadwal aktif belum berubah.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedRun.payload &&
                      selectedRun.payload.stats.unscheduledPeriods === 0 ? (
                        <form action={commitScheduleRunAction}>
                          <input
                            type="hidden"
                            name="runId"
                            value={selectedRun.id}
                          />
                          <input
                            type="hidden"
                            name="semesterId"
                            value={selectedRun.semesterId}
                          />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <ConfirmSubmit
                            variant="primary"
                            confirmVariant="primary"
                            confirmLabel="Ya, terapkan"
                            pendingText="Menerapkan..."
                            title="Terapkan draft ke jadwal?"
                            message="Draft sudah penuh. Commit akan menolak bila ada slot yang berubah menjadi kosong."
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Commit ke Jadwal Aktif
                          </ConfirmSubmit>
                        </form>
                      ) : (
                        <div className="space-y-1">
                          <Button type="button" variant="primary" disabled>
                            <CheckCircle2 className="h-4 w-4" />
                            Commit ke Jadwal Aktif
                          </Button>
                          <p className="text-xs font-medium text-amber-800">
                            Draft masih memiliki slot kosong; commit
                            dinonaktifkan.
                          </p>
                        </div>
                      )}
                      <form action={cancelScheduleRunAction}>
                        <input type="hidden" name="runId" value={selectedRun.id} />
                        <input type="hidden" name="returnTo" value={returnTo} />
                        <ConfirmSubmit
                          variant="secondary"
                          confirmVariant="danger"
                          confirmLabel="Ya, batalkan"
                          pendingText="Membatalkan..."
                          title="Batalkan draft?"
                          message="Draft akan ditandai dibatalkan dan tidak dapat di-commit."
                        >
                          <XCircle className="h-4 w-4" />
                          Batalkan Draft
                        </ConfirmSubmit>
                      </form>
                    </div>
                  </div>
                ) : null}
                {selectedRun.payload ? (
                  <>
                    <div className="grid gap-3 sm:grid-cols-4">
                      <StatCard
                        label="Blok jadwal"
                        value={selectedRun.payload.rows.length}
                      />
                      <StatCard
                        label="JP ditempatkan"
                        value={selectedRun.payload.stats.placedPeriods}
                        tone="success"
                      />
                      <StatCard
                        label="JP gagal"
                        value={selectedRun.payload.stats.unscheduledPeriods}
                        tone="danger"
                      />
                      <StatCard
                        label="Batas berurutan"
                        value={selectedRun.payload.options.maxConsecutive}
                      />
                    </div>

                    {selectedRun.payload.selectedPatterns &&
                    selectedRun.payload.selectedPatterns.length > 0 ? (
                      <SelectedPatternsAnalysis
                        rows={selectedRun.payload.selectedPatterns}
                      />
                    ) : null}

                    {selectedRun.payload.skippedClasses &&
                    selectedRun.payload.skippedClasses.length > 0 ? (
                      <Alert variant="info">
                        Kelas dilewati karena sudah punya jadwal aktif:{" "}
                        {selectedRun.payload.skippedClasses
                          .map((row) => row.label)
                          .join(", ")}
                        . Edit jadwal kelas tersebut di menu Jadwal.
                      </Alert>
                    ) : null}

                    {selectedRun.payload.unscheduled.length > 0 ? (
                      <div className="space-y-2">
                        <p className="flex items-center gap-2 text-sm font-semibold text-amber-700">
                          <TriangleAlert className="h-4 w-4" />
                          Slot gagal ditempatkan
                        </p>
                        <ul className="divide-y divide-slate-100 rounded-xl border border-amber-200 bg-amber-50/40">
                          {selectedRun.payload.unscheduled.map((item, index) => (
                            <li
                              key={`${item.assignmentId}-${index}`}
                              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                            >
                              <span>
                                <span className="font-medium text-slate-800">
                                  {item.classLabel} · {item.subjectName}
                                </span>{" "}
                                <span className="text-slate-500">
                                  ({item.teacherName})
                                </span>
                              </span>
                              <span className="text-xs text-amber-700">
                                {item.reason}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {selectedRun.payload.rows.length === 0 ? (
                      <EmptyState
                        title="Tidak ada blok pada draft"
                        description="Periksa readiness dan opsi generate, lalu buat pratinjau ulang."
                        icon={<CalendarClock className="h-8 w-8" />}
                      />
                    ) : (
                      <ScheduleDraftPreview
                        rows={selectedRun.payload.rows}
                        days={
                          selectedRun.payload.options.days ??
                          readiness.activeDays.map((day) => ({
                            dayOfWeek: day.dayOfWeek,
                            periods: day.lessonPeriods,
                          }))
                        }
                      />
                    )}
                  </>
                ) : (
                  <Alert variant="warning">
                    Draft ini tidak memiliki payload yang dapat ditampilkan.
                  </Alert>
                )}
              </CardContent>
            </Card>
          ) : null}

          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Riwayat Run
            </h2>
            {runs.length === 0 ? (
              <EmptyState
                title="Belum ada riwayat generator"
                description="Buat pratinjau pertama untuk semester ini."
                icon={<CalendarClock className="h-8 w-8" />}
              />
            ) : (
              <Table containerClassName={TABLE_SCROLL_CLASS}>
                <TableHeader sticky>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Dibuat oleh</TableHead>
                    <TableHead>Ringkasan</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((run) => {
                    const summary = run.summary as
                      | { placedPeriods?: number; unscheduledPeriods?: number }
                      | null;
                    return (
                      <TableRow key={run.id}>
                        <TableCell className="whitespace-nowrap">
                          {new Date(run.createdAt).toLocaleString("id-ID")}
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusVariant[run.status]}>
                            {SCHEDULE_RUN_STATUS_LABELS[run.status]}
                          </Badge>
                        </TableCell>
                        <TableCell>{run.createdByName}</TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {summary
                            ? `${summary.placedPeriods ?? 0} JP ditempatkan, ${
                                summary.unscheduledPeriods ?? 0
                              } gagal`
                            : "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap justify-end gap-1">
                            <Link
                              href={`/jadwal/generate?semesterId=${selectedSemester.id}&runId=${run.id}`}
                              className={buttonVariants({
                                variant: "ghost",
                                size: "sm",
                              })}
                            >
                              Lihat
                            </Link>
                            {run.status !== "COMMITTED" ? (
                              <form action={deleteScheduleRunAction}>
                                <input
                                  type="hidden"
                                  name="runId"
                                  value={run.id}
                                />
                                <input
                                  type="hidden"
                                  name="returnTo"
                                  value={returnTo}
                                />
                                <ConfirmSubmit
                                  variant="ghost"
                                  size="sm"
                                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                  confirmVariant="danger"
                                  confirmLabel="Ya, hapus"
                                  pendingText="Menghapus..."
                                  title="Hapus riwayat generator?"
                                  message="Riwayat ini akan dihapus permanen. Jadwal yang sudah di-commit tidak terpengaruh."
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Hapus
                                </ConfirmSubmit>
                              </form>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
