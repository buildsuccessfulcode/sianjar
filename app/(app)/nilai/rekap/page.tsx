import type { Metadata } from "next";
import {
  Download,
  FileSpreadsheet,
  GraduationCap,
} from "lucide-react";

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
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/form";
import { NavigationSubmitButton } from "@/components/ui/navigation-submit-button";
import { PageHeader } from "@/components/ui/page-header";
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
  getClassFinalGradesMatrix,
  type ClassFinalGradesMatrix,
} from "@/data-access/grading";
import {
  getActiveSemester,
  listClasses,
  listSemesters,
} from "@/data-access/master";
import { requirePagePermission } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { classLabel, semesterLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "Rekap Nilai Kelas" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function exportHref(semesterId: string, classId: string) {
  return `/nilai/rekap/export?semesterId=${semesterId}&classId=${classId}`;
}

function MatrixPreview({ matrix }: { matrix: ClassFinalGradesMatrix }) {
  if (matrix.students.length === 0 || matrix.subjects.length === 0) {
    return (
      <EmptyState
        title="Belum ada data untuk direkap"
        description="Pastikan kelas memiliki siswa aktif dan kurikulum yang sudah diatur."
        icon={<FileSpreadsheet className="h-8 w-8" />}
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table containerClassName={TABLE_SCROLL_CLASS}>
        <TableHeader sticky>
          <TableRow>
            <TableHead className="w-12">No</TableHead>
            <TableHead>NISN</TableHead>
            <TableHead>Nama Siswa</TableHead>
            <TableHead className="text-center">L/P</TableHead>
            {matrix.subjects.map((subject) => (
              <TableHead
                key={subject.id}
                className="whitespace-nowrap text-center"
                title={subject.name}
              >
                {subject.code}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {matrix.students.map((student, index) => (
            <TableRow key={student.id}>
              <TableCell className="text-slate-500">{index + 1}</TableCell>
              <TableCell className="whitespace-nowrap text-slate-600">
                {student.nisn}
              </TableCell>
              <TableCell className="whitespace-nowrap font-medium text-slate-800">
                {student.name}
              </TableCell>
              <TableCell className="text-center text-slate-500">
                {student.gender}
              </TableCell>
              {matrix.subjects.map((subject) => {
                const cell = matrix.cells.get(student.id)?.get(subject.id);
                return (
                  <TableCell
                    key={subject.id}
                    className={
                      cell
                        ? "text-center font-medium text-slate-800"
                        : "bg-amber-50 text-center text-amber-700"
                    }
                    title={cell ? undefined : "Belum difinalisasi"}
                  >
                    {cell?.finalScore ?? "–"}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default async function ClassGradeRecapPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requirePagePermission("read:rapor");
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

  const canReadAll = hasPermission(user.roles, "read:nilai_all");
  const allClasses = selectedSemester
    ? await listClasses(selectedSemester.academicYearId)
    : [];
  const classes = allClasses.filter(
    (row) =>
      row.isActive && (canReadAll || row.homeroomTeacherId === user.id),
  );

  const selectedClass =
    classes.find((row) => row.id === params.classId) ?? classes[0] ?? null;

  const matrix =
    selectedSemester && selectedClass
      ? await getClassFinalGradesMatrix(
          { semesterId: selectedSemester.id, classId: selectedClass.id },
          user,
        )
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rekap Nilai Kelas"
        description="Matriks nilai akhir seluruh mapel per kelas untuk input rapor. Nilai diambil dari snapshot finalisasi; mapel yang belum final ditandai."
        actions={
          matrix ? (
            <a
              href={exportHref(matrix.context.semesterId, matrix.context.classId)}
              className={buttonVariants({ variant: "primary" })}
            >
              <Download className="h-4 w-4" />
              Unduh Excel
            </a>
          ) : null
        }
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Semester</CardTitle>
          <CardDescription>
            Rekap mengikuti kurikulum kelas pada tahun ajaran semester terpilih.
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

      {!selectedSemester ? (
        <Alert variant="warning">
          Belum ada semester. Buat semester terlebih dahulu di menu Tahun Ajaran.
        </Alert>
      ) : classes.length === 0 ? (
        <Alert variant="warning">
          {canReadAll
            ? "Belum ada kelas aktif pada tahun ajaran semester ini."
            : "Anda tidak tercatat sebagai wali kelas pada semester ini."}
        </Alert>
      ) : (
        <>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <GraduationCap className="h-4 w-4" />
                Kelas
              </CardTitle>
              <CardDescription>
                Pilih kelas yang ingin direkap. Wali kelas hanya melihat kelasnya.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                method="get"
                className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
              >
                <input
                  type="hidden"
                  name="semesterId"
                  value={selectedSemester.id}
                />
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

          {matrix ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  {classLabel(matrix.context)} ·{" "}
                  {semesterLabel(
                    matrix.context.semesterName,
                    matrix.context.academicYearName,
                  )}
                </h2>
                <Badge variant="neutral">
                  {matrix.summary.studentCount} siswa
                </Badge>
                <Badge variant="primary">
                  {matrix.summary.subjectCount} mapel
                </Badge>
              </div>

              {matrix.summary.incompleteSubjectCount > 0 ? (
                <Alert variant="warning">
                  {matrix.summary.incompleteSubjectCount} mapel belum lengkap (
                  {matrix.summary.missingCellCount} sel kosong). Sel yang belum
                  difinalisasi ditandai kuning dan tetap boleh diekspor.
                </Alert>
              ) : matrix.summary.subjectCount > 0 ? (
                <Alert variant="success">
                  Semua mapel sudah difinalisasi dan siap untuk input rapor.
                </Alert>
              ) : null}

              <Card>
                <CardContent className="p-0">
                  <MatrixPreview matrix={matrix} />
                </CardContent>
              </Card>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
