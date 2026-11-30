import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Sparkles,
  TriangleAlert,
  XCircle,
} from "lucide-react";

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
  getScheduleRun,
  listScheduleRuns,
} from "@/data-access/schedule-generation";
import { DAY_NAMES, SCHEDULE_RUN_STATUS_LABELS } from "@/db/schema/enums";
import { requirePagePermission } from "@/lib/dal";
import {
  cancelScheduleRunAction,
  commitScheduleRunAction,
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

  const readiness = selectedSemester
    ? await getGenerationReadiness(selectedSemester.id)
    : null;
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
            <Button type="submit">Tampilkan</Button>
          </form>
        </CardContent>
      </Card>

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

            {readiness.warnings.length > 0 ? (
              <div className="space-y-2">
                {readiness.warnings.map((warning, index) => (
                  <Alert
                    key={`${warning.level}-${index}`}
                    variant={warning.level === "error" ? "danger" : "warning"}
                  >
                    <span>{warning.message}</span>
                    {warning.code ? (
                      <Link
                        href={`/jadwal/jam?semesterId=${selectedSemester.id}`}
                        className="mt-1 inline-flex text-sm font-semibold underline underline-offset-2"
                      >
                        Atur / salin jam pelajaran
                      </Link>
                    ) : null}
                  </Alert>
                ))}
              </div>
            ) : (
              <Alert variant="success">
                Konfigurasi siap. Semua hari aktif memiliki jam dan pembagian JP
                sudah lengkap.
              </Alert>
            )}
          </section>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4" />
                Buat Pratinjau
              </CardTitle>
              <CardDescription>
                Generator memakai algoritma greedy dengan randomized restart.
                Hasil berupa draft yang dapat diperiksa sebelum diterapkan.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                action={generateScheduleAction}
                className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
              >
                <input type="hidden" name="semesterId" value={selectedSemester.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <Field
                  label="Batas JP berurutan"
                  htmlFor="maxConsecutive"
                  name="maxConsecutive"
                  hint="Maksimal JP mapel sama berturut-turut."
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
                <SubmitButton
                  pendingText="Menyusun jadwal..."
                  className="sm:justify-self-end"
                >
                  <Sparkles className="h-4 w-4" />
                  Buat Pratinjau
                </SubmitButton>
              </form>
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
                  </CardTitle>
                  <CardDescription>
                    Dibuat oleh {selectedRun.createdByName} ·{" "}
                    {new Date(selectedRun.createdAt).toLocaleString("id-ID")}
                  </CardDescription>
                </div>
                {selectedRun.status === "DRAFT" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <form action={commitScheduleRunAction}>
                      <input type="hidden" name="runId" value={selectedRun.id} />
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
                        message="Baris yang valid akan ditambahkan sebagai jadwal. Baris yang bentrok akan dilewati."
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Commit ke Jadwal
                      </ConfirmSubmit>
                    </form>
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
                        Batalkan
                      </ConfirmSubmit>
                    </form>
                  </div>
                ) : null}
              </CardHeader>
              <CardContent className="space-y-4">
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
                      <Table containerClassName={TABLE_SCROLL_CLASS}>
                        <TableHeader sticky>
                          <TableRow>
                            <TableHead>Hari</TableHead>
                            <TableHead>Jam</TableHead>
                            <TableHead>Kelas</TableHead>
                            <TableHead>Mapel</TableHead>
                            <TableHead>Guru</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {selectedRun.payload.rows.map((row, index) => (
                            <TableRow
                              key={`${row.classId}-${row.subjectId}-${row.dayOfWeek}-${row.periodStart}-${index}`}
                            >
                              <TableCell>
                                {DAY_NAMES[row.dayOfWeek - 1]}
                              </TableCell>
                              <TableCell>
                                {row.periodStart === row.periodEnd
                                  ? `Jam ${row.periodStart}`
                                  : `Jam ${row.periodStart}–${row.periodEnd}`}
                              </TableCell>
                              <TableCell>{row.classLabel}</TableCell>
                              <TableCell>{row.subjectName}</TableCell>
                              <TableCell>{row.teacherName}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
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
                          <div className="flex justify-end">
                            <Link
                              href={`/jadwal/generate?semesterId=${selectedSemester.id}&runId=${run.id}`}
                              className={buttonVariants({
                                variant: "ghost",
                                size: "sm",
                              })}
                            >
                              Lihat
                            </Link>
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
