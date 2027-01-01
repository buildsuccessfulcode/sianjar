import type { Metadata } from "next";
import {
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react";

import { BulkClassSubjectsForm } from "@/components/domain/bulk-class-subjects-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ModalForm } from "@/components/ui/modal-form";
import { NavigationSubmitButton } from "@/components/ui/navigation-submit-button";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import {
  TABLE_SCROLL_CLASS,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  listEligibleTeachers,
  listClassSubjectRows,
} from "@/data-access/curriculum";
import {
  getActiveAcademicYear,
  getActiveSemester,
  listAcademicYears,
  listClasses,
  listSemesters,
  listSubjects,
} from "@/data-access/master";
import { listSemesterDays } from "@/data-access/semester-days";
import {
  listSessionPatternGroups,
  type SessionPatternGroup,
} from "@/data-access/session-patterns";
import { listTimeSlots } from "@/data-access/time-slots";
import { requirePagePermission } from "@/lib/dal";
import { buildListHref } from "@/lib/pagination";
import { formatPattern } from "@/lib/schedule-generator/patterns";
import { classLabel } from "@/lib/utils";
import {
  importCurriculum,
  removeClassSubject,
  removeSessionPattern,
  saveClassSubject,
  saveClassSubjectsBulk,
  saveSessionPattern,
} from "./actions";

export const metadata: Metadata = { title: "Kurikulum Kelas" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function SessionPatternFields({
  group,
}: {
  group?: SessionPatternGroup;
}) {
  const weeklyId = group
    ? `pattern_weekly_${group.weeklyPeriods}`
    : "sessionPatternWeekly";
  const patternsId = group
    ? `pattern_patterns_${group.weeklyPeriods}`
    : "sessionPatternPatterns";

  return (
    <>
      <input type="hidden" name="mode" value={group ? "edit" : "create"} />
      <Field
        label="JP guru"
        htmlFor={weeklyId}
        required
        hint={
          group
            ? "JP tidak dapat diubah dari modal ubah. Hapus grup ini lalu tambah JP baru bila perlu."
            : "Satu JP cukup dibuat sekali; isi semua opsi polanya sekaligus."
        }
      >
        <Input
          id={weeklyId}
          name="weeklyPeriods"
          type="number"
          min={1}
          max={40}
          defaultValue={group?.weeklyPeriods ?? 6}
          readOnly={Boolean(group)}
          className={group ? "bg-slate-50" : undefined}
          required
        />
      </Field>
      <Field
        label="Pola sesi"
        htmlFor={patternsId}
        hint="Satu pola per baris; urutan baris menjadi prioritas pencobaan. Pisahkan ukuran dengan koma atau +, mis. 4,2 atau 4+2. Total tiap pola wajib sama dengan JP guru."
        required
      >
        <Textarea
          id={patternsId}
          name="patterns"
          rows={5}
          placeholder={"3,3\n4,2\n2,2,2"}
          defaultValue={group?.patterns.map((sizes) => sizes.join(",")).join("\n") ?? ""}
          required
        />
      </Field>
    </>
  );
}

export default async function CurriculumPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requirePagePermission("manage:kurikulum");
  const params = await searchParams;

  const [
    years,
    activeYear,
    semesters,
    activeSemester,
    subjects,
    sessionPatternGroups,
  ] = await Promise.all([
    listAcademicYears(),
    getActiveAcademicYear(),
    listSemesters(),
    getActiveSemester(),
    listSubjects(),
    listSessionPatternGroups(),
  ]);

  const patternsByWeekly = new Map<number, number[][]>();
  for (const group of sessionPatternGroups) {
    patternsByWeekly.set(group.weeklyPeriods, group.patterns);
  }

  const selectedYear =
    years.find((row) => row.id === params.academicYearId) ??
    years.find((row) => row.id === activeYear?.id) ??
    years[0] ??
    null;

  const classes = selectedYear ? await listClasses(selectedYear.id) : [];
  const selectedClass =
    classes.find((row) => row.id === params.classId) ?? classes[0] ?? null;

  const rows =
    selectedYear && selectedClass
      ? await listClassSubjectRows({
          academicYearId: selectedYear.id,
          classId: selectedClass.id,
        })
      : [];

  const subjectIds = [...new Set(rows.map((row) => row.subjectId))];
  const teacherLists = await Promise.all(
    subjectIds.map((subjectId) => listEligibleTeachers(subjectId)),
  );
  const teachersBySubject = new Map(
    subjectIds.map((subjectId, index) => [subjectId, teacherLists[index]]),
  );

  const usedSubjectIds = new Set(rows.map((row) => row.subjectId));
  const availableSubjects = subjects.filter(
    (subject) => subject.isActive && !usedSubjectIds.has(subject.id),
  );

  const totalWeekly = rows.reduce((total, row) => total + row.weeklyPeriods, 0);

  const capacitySemester =
    selectedYear && activeSemester?.academicYearId === selectedYear.id
      ? activeSemester
      : semesters.find((row) => row.academicYearId === selectedYear?.id) ?? null;
  let capacity: number | null = null;
  if (capacitySemester) {
    const [days, slots] = await Promise.all([
      listSemesterDays(capacitySemester.id),
      listTimeSlots(capacitySemester.id),
    ]);
    capacity = days
      .filter((day) => day.isActive)
      .reduce(
        (total, day) =>
          total +
          slots.filter(
            (slot) =>
              slot.dayOfWeek === day.dayOfWeek && slot.kind === "LESSON",
          ).length,
        0,
      );
  }

  const returnTo = buildListHref("/kurikulum", params);
  const capacityExceeded =
    capacity !== null && totalWeekly > capacity;
  const capacityShortfall =
    capacity !== null && totalWeekly < capacity;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kurikulum Kelas"
        description="Tentukan JP mingguan tiap mapel per kelas dan bagi JP tersebut ke guru pengampu."
        actions={
          selectedYear ? (
            <div className="flex flex-wrap items-center gap-2">
              <ModalForm
                action={importCurriculum}
                triggerLabel="Import Excel"
                triggerIcon={<Upload className="h-4 w-4" />}
                triggerVariant="secondary"
                title="Import Kurikulum dari Excel"
                description={`Impor JP mapel untuk semua kelas pada tahun ajaran ${selectedYear.name}.`}
                submitLabel="Import Kurikulum"
                pendingText="Mengimpor..."
                size="lg"
              >
                <input
                  type="hidden"
                  name="academicYearId"
                  value={selectedYear.id}
                />
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  <p>
                    Unduh template, isi sheet{" "}
                    <span className="font-medium text-slate-900">
                      Kurikulum
                    </span>
                    , lalu unggah kembali file{" "}
                    <span className="font-medium text-slate-900">.xlsx</span>.
                  </p>
                  <a
                    href={`/kurikulum/template?year=${selectedYear.id}`}
                    className={buttonVariants({
                      variant: "secondary",
                      size: "sm",
                    })}
                  >
                    <Download className="h-4 w-4" />
                    Unduh Template Excel
                  </a>
                  <p className="text-xs text-slate-500">
                    Gunakan kode mapel yang sudah ada. Baris dengan kelas dan
                    mapel yang sama akan dijumlahkan. Mapel yang sudah ada
                    diperbarui JP-nya.
                  </p>
                  {classes.length > 0 ? (
                    <p className="text-xs text-slate-500">
                      Kelas tersedia: {classes.map(classLabel).join(", ")}.
                    </p>
                  ) : null}
                </div>
                <Field
                  label="File Excel"
                  htmlFor="file"
                  required
                  hint="Format .xlsx, maksimal 5 MB dan 2000 baris."
                >
                  <Input
                    id="file"
                    name="file"
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    required
                  />
                </Field>
              </ModalForm>
              {selectedClass && availableSubjects.length > 0 ? (
                <ModalForm
                  action={saveClassSubjectsBulk}
                  returnTo={returnTo}
                  triggerLabel="Tambah Mapel"
                  triggerIcon={<Plus className="h-4 w-4" />}
                  title="Tambah Mapel Kelas"
                  description="Centang beberapa mapel sekaligus, lalu atur JP per minggu untuk masing-masing."
                  submitLabel="Tambah Mapel"
                  pendingText="Menambahkan..."
                  size="lg"
                >
                  <BulkClassSubjectsForm
                    classId={selectedClass.id}
                    subjects={availableSubjects.map((subject) => ({
                      id: subject.id,
                      code: subject.code,
                      name: subject.name,
                    }))}
                  />
                </ModalForm>
              ) : null}
            </div>
          ) : null
        }
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="h-4 w-4 text-indigo-500" />
            Pilih Kelas
          </CardTitle>
          <CardDescription>
            JP mapel berlaku per kelas pada tahun ajaran terpilih.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            method="get"
            className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]"
          >
            <Field label="Tahun ajaran" htmlFor="academicYearId">
              <Select
                id="academicYearId"
                name="academicYearId"
                defaultValue={selectedYear?.id ?? ""}
              >
                {years.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Kelas" htmlFor="classId">
              <Select
                id="classId"
                name="classId"
                defaultValue={selectedClass?.id ?? ""}
              >
                {classes.map((row) => (
                  <option key={row.id} value={row.id}>
                    {classLabel(row)}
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

      {capacity !== null ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard
            label="Total JP kelas"
            value={`${totalWeekly} JP`}
            hint={`${rows.length} mapel aktif`}
            icon={<BookOpen className="h-5 w-5" />}
            tone="primary"
          />
          <StatCard
            label="Kapasitas minggu"
            value={`${capacity} JP`}
            hint={
              capacitySemester
                ? `${capacitySemester.name} · ${capacitySemester.academicYearName}`
                : undefined
            }
            icon={<CalendarClock className="h-5 w-5" />}
          />
          <StatCard
            label="Sisa kapasitas"
            value={`${capacity - totalWeekly} JP`}
            hint={
              capacityExceeded
                ? "Melebihi kapasitas"
                : capacityShortfall
                  ? "Belum penuh — generator menolak"
                  : "Penuh"
            }
            icon={
              capacityExceeded || capacityShortfall ? (
                <TriangleAlert className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )
            }
            tone={
              capacityExceeded
                ? "danger"
                : capacityShortfall
                  ? "warning"
                  : "success"
            }
          />
        </div>
      ) : null}

      {capacityExceeded ? (
        <Alert variant="warning" title="Kebutuhan JP melebihi kapasitas">
          Total JP kelas {totalWeekly} melebihi kapasitas {capacity} JP per
          minggu. Generator tidak akan dapat menempatkan semua JP.
        </Alert>
      ) : null}

      {capacity !== null && capacityShortfall ? (
        <Alert variant="warning" title="Total JP belum penuh">
          Total JP kelas {totalWeekly} kurang {capacity - totalWeekly} JP dari
          kapasitas {capacity} JP (jumlah slot LESSON di /jadwal/jam). Generator
          membutuhkan total JP sama dengan kapasitas agar setiap hari terisi
          penuh.
        </Alert>
      ) : null}

      {!selectedYear || !selectedClass ? (
        <Alert variant="warning">
          Belum ada tahun ajaran atau kelas. Lengkapi data master terlebih
          dahulu.
        </Alert>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Belum ada mapel untuk kelas ini"
          description="Tambahkan mapel dan JP mingguannya untuk memulai penyusunan kurikulum kelas."
          icon={<BookOpenCheck className="h-8 w-8" />}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
              <BookOpen className="h-4 w-4" />
              Daftar Mapel
              <Badge variant="neutral">{rows.length} mapel</Badge>
            </h2>
            <span className="text-sm text-slate-500">
              Total{" "}
              <span className="font-medium text-slate-900">{totalWeekly} JP</span>{" "}
              / minggu
            </span>
          </div>
          <Table containerClassName={TABLE_SCROLL_CLASS}>
            <TableHeader sticky>
            <TableRow>
              <TableHead>Mapel</TableHead>
              <TableHead>JP / minggu</TableHead>
              <TableHead>Pembagian guru</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const teachers = teachersBySubject.get(row.subjectId) ?? [];
              const balanced = row.assignedPeriods === row.weeklyPeriods;
              return (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-medium text-slate-900">
                      {row.subjectName}
                    </p>
                    <p className="text-xs text-slate-500">{row.subjectCode}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="primary">{row.weeklyPeriods} JP</Badge>
                  </TableCell>
                  <TableCell>
                    {row.assignments.length === 0 ? (
                      <span className="text-xs text-slate-500">
                        Belum dibagi
                      </span>
                    ) : (
                      <ul className="space-y-1 text-sm">
                        {row.assignments.map((assignment) => (
                          <li key={assignment.id}>
                            {assignment.teacherName}{" "}
                            <span className="text-slate-500">
                              · {assignment.weeklyPeriods} JP
                            </span>
                            {assignment.sessionSizes &&
                            assignment.sessionSizes.length > 0 ? (
                              <span className="text-slate-400">
                                {" "}
                                (override:{" "}
                                {formatPattern(assignment.sessionSizes)})
                              </span>
                            ) : (patternsByWeekly.get(
                                assignment.weeklyPeriods,
                              ) ?? []
                              ).length > 0 ? (
                              <span className="text-slate-400">
                                {" "}
                                (global:{" "}
                                {(patternsByWeekly.get(
                                  assignment.weeklyPeriods,
                                ) ?? []
                                )
                                  .map(formatPattern)
                                  .join(" / ")}
                                )
                              </span>
                            ) : (
                              <span className="text-slate-400">
                                {" "}
                                (fleksibel)
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={balanced ? "success" : "warning"}>
                      {balanced
                        ? "Cocok"
                        : `${row.assignedPeriods}/${row.weeklyPeriods} JP`}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-1">
                      <ModalForm
                        action={saveClassSubject}
                        returnTo={returnTo}
                        triggerLabel="Ubah JP & Guru"
                        triggerIcon={<Pencil className="h-3.5 w-3.5" />}
                        triggerVariant="ghost"
                        triggerSize="sm"
                        title={`Ubah JP & Guru · ${row.subjectName}`}
                        description="Atur JP mapel dan pembagian guru sekaligus. Total JP guru harus sama dengan JP mapel."
                        submitLabel="Simpan JP & Guru"
                        size="lg"
                      >
                        <input type="hidden" name="id" value={row.id} />
                        <Field
                          label="JP per minggu"
                          htmlFor="weeklyPeriods"
                          name="weeklyPeriods"
                          required
                        >
                          <Input
                            id="weeklyPeriods"
                            name="weeklyPeriods"
                            type="number"
                            min={1}
                            max={40}
                            defaultValue={row.weeklyPeriods}
                            required
                          />
                        </Field>
                        {teachers.length === 0 ? (
                          <Alert variant="warning">
                            Belum ada guru yang dipetakan ke mapel ini. Atur di
                            menu Mapping Guru–Mapel. JP mapel hanya dapat diubah
                            bila belum ada pembagian guru.
                          </Alert>
                        ) : (
                          <div className="mt-4 space-y-3">
                            <p className="text-sm text-slate-500">
                              Isi JP untuk guru yang mengampu. Kosongkan atau isi
                              0 bila tidak mengampu. Total JP guru harus sama
                              dengan JP mapel. Kolom sesi bersifat opsional:
                              kosongkan untuk mengikuti{" "}
                              <span className="font-medium">
                                Pola Sesi Global
                              </span>{" "}
                              sesuai JP guru, atau isi manual untuk override
                              (mis.{" "}
                              <span className="font-medium">4,2</span>).
                            </p>
                            {teachers.map((teacher) => {
                              const existing = row.assignments.find(
                                (assignment) =>
                                  assignment.teacherId === teacher.id,
                              );
                              const globalOptions = patternsByWeekly.get(
                                existing?.weeklyPeriods ?? 0,
                              );
                              return (
                                <div
                                  key={teacher.id}
                                  className="space-y-2 rounded-lg border border-slate-200 p-3"
                                >
                                  <p className="text-sm font-medium text-slate-800">
                                    {teacher.name}
                                  </p>
                                  <div className="grid gap-2 sm:grid-cols-2">
                                    <Field
                                      label="JP / minggu"
                                      htmlFor={`teacher_${teacher.id}`}
                                    >
                                      <Input
                                        id={`teacher_${teacher.id}`}
                                        name={`teacher_${teacher.id}`}
                                        type="number"
                                        min={0}
                                        max={40}
                                        defaultValue={existing?.weeklyPeriods ?? 0}
                                      />
                                    </Field>
                                    <Field
                                      label="Sesi (opsional)"
                                      htmlFor={`teacher_${teacher.id}_sessions`}
                                      hint={
                                        globalOptions &&
                                        globalOptions.length > 0
                                          ? `Otomatis memakai pola global: ${globalOptions
                                              .map(formatPattern)
                                              .join(" / ")}. Isi untuk override.`
                                          : "Otomatis fleksibel karena JP ini belum punya pola global. Isi untuk override."
                                      }
                                    >
                                      <Input
                                        id={`teacher_${teacher.id}_sessions`}
                                        name={`teacher_${teacher.id}_sessions`}
                                        type="text"
                                        placeholder="Otomatis (global)"
                                        defaultValue={
                                          existing?.sessionSizes?.join(",") ?? ""
                                        }
                                      />
                                    </Field>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </ModalForm>
                      <form action={removeClassSubject}>
                        <input type="hidden" name="id" value={row.id} />
                        <input type="hidden" name="returnTo" value={returnTo} />
                        <ConfirmSubmit
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          message={`Hapus ${row.subjectName} dari kelas ini beserta pembagian gurunya?`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </ConfirmSubmit>
                      </form>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
          </Table>
        </div>
      )}

      <Card id="pola-sesi" className="scroll-mt-24">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <SlidersHorizontal className="h-4 w-4 text-indigo-500" />
                Pola Sesi Global
              </CardTitle>
              <CardDescription>
                Opsi pembagian sesi berdasarkan JP guru pada satu assignment
                kelas-mapel. Satu JP cukup dibuat sekali lalu isi beberapa
                pola sekaligus, mis. 6 JP berisi 3+3, 4+2, dan 2+2+2. Urutan
                baris menjadi prioritas pencobaan saat generate; sistem memilih
                pola yang feasible. JP yang belum memiliki pola akan dijadwalkan
                fleksibel. Override sesi per guru tetap dapat diisi di modal
                Ubah JP &amp; Guru.
              </CardDescription>
            </div>
            <ModalForm
              action={saveSessionPattern}
              triggerLabel="Tambah Pola"
              triggerIcon={<Plus className="h-4 w-4" />}
              triggerVariant="secondary"
              triggerClassName="shrink-0 self-start whitespace-nowrap"
              title="Tambah Pola Sesi Global"
              description="Tentukan JP guru sekali, lalu isi semua opsi pola satu per baris."
              submitLabel="Tambah Pola"
              pendingText="Menambahkan..."
              size="lg"
            >
              <SessionPatternFields />
            </ModalForm>
          </div>
        </CardHeader>
        <CardContent>
          {sessionPatternGroups.length === 0 ? (
            <Alert variant="info">
              Belum ada pola sesi global. Assignment guru yang tidak memiliki
              override sesi akan dijadwalkan fleksibel (dibatasi jam berurutan
              pada opsi generate).
            </Alert>
          ) : (
            <Table containerClassName={TABLE_SCROLL_CLASS}>
              <TableHeader sticky>
                <TableRow>
                  <TableHead>JP guru</TableHead>
                  <TableHead>Opsi pola sesi (urut prioritas)</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessionPatternGroups.map((group) => (
                  <TableRow key={group.weeklyPeriods}>
                    <TableCell>
                      <Badge variant="primary">
                        {group.weeklyPeriods} JP
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ol className="flex flex-wrap gap-1.5">
                        {group.patterns.map((sizes, index) => (
                          <li key={`${group.weeklyPeriods}-${sizes.join("-")}`}>
                            <Badge variant={index === 0 ? "primary" : "neutral"}>
                              {formatPattern(sizes)}
                            </Badge>
                          </li>
                        ))}
                      </ol>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap justify-end gap-1">
                        <ModalForm
                          action={saveSessionPattern}
                          triggerLabel="Ubah"
                          triggerIcon={<Pencil className="h-3.5 w-3.5" />}
                          triggerVariant="ghost"
                          triggerSize="sm"
                          title={`Ubah Pola Sesi · ${group.weeklyPeriods} JP`}
                          description="Ubah seluruh opsi pola untuk JP ini. Satu pola per baris; urutan baris menjadi prioritas."
                          submitLabel="Simpan Pola"
                          size="lg"
                        >
                          <SessionPatternFields group={group} />
                        </ModalForm>
                        <form action={removeSessionPattern}>
                          <input
                            type="hidden"
                            name="weeklyPeriods"
                            value={group.weeklyPeriods}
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
                            message={`Hapus semua pola untuk ${group.weeklyPeriods} JP? Assignment yang memakai override tetap aman.`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </ConfirmSubmit>
                        </form>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
