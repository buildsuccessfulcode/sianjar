import type { Metadata } from "next";
import Link from "next/link";
import {
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  Plus,
  Tags,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/form";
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
import { listTeachingScopes } from "@/data-access/grading";
import { getActiveSemester, listSemesters } from "@/data-access/master";
import { requirePagePermission } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { classLabel, semesterLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "Penilaian" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function GradingPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requirePagePermission("read:nilai_own");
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

  const scopes = selectedSemester
    ? await listTeachingScopes(user, { semesterId: selectedSemester.id })
    : [];

  const totalAssessments = scopes.reduce(
    (total, row) => total + row.assessmentCount,
    0,
  );
  const finalizedScopes = scopes.filter(
    (row) => row.studentCount > 0 && row.finalizedCount >= row.studentCount,
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Penilaian Siswa"
        description="Input asesmen formatif dan sumatif, hitung nilai rapor dari komponen absensi, formatif, dan sumatif."
        actions={
          <>
            {hasPermission(user.roles, "read:rapor") ? (
              <Link
                href="/nilai/rekap"
                className={buttonVariants({ variant: "secondary" })}
              >
                <FileSpreadsheet className="h-4 w-4" />
                Rekap Nilai Kelas
              </Link>
            ) : null}
            {hasPermission(user.roles, "manage:grading_scheme") ? (
              <Link
                href="/nilai/skema"
                className={buttonVariants({ variant: "secondary" })}
              >
                <ClipboardCheck className="h-4 w-4" />
                Skema Nilai
              </Link>
            ) : null}
            {hasPermission(user.roles, "manage:assessment_categories") ? (
              <Link
                href="/nilai/kategori"
                className={buttonVariants({ variant: "secondary" })}
              >
                <Tags className="h-4 w-4" />
                Kategori
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Kelas-mapel"
          value={scopes.length}
          hint="Sesuai jadwal dan akses Anda"
          icon={<ClipboardList className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Asesmen"
          value={totalAssessments}
          hint="Formatif + sumatif"
          icon={<ClipboardCheck className="h-5 w-5" />}
        />
        <StatCard
          label="Sudah final"
          value={`${finalizedScopes}/${scopes.length}`}
          hint="Kelas-mapel dengan nilai final"
          icon={<Users className="h-5 w-5" />}
          tone="success"
        />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Pilih Semester</CardTitle>
          <CardDescription>
            Nilai terikat ke semester dan tahun ajaran melalui jadwal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label="Semester" htmlFor="semesterId" className="flex-1">
              <Select
                id="semesterId"
                name="semesterId"
                defaultValue={selectedSemester?.id ?? ""}
              >
                {semesters.map((semester) => (
                  <option key={semester.id} value={semester.id}>
                    {semesterLabel(semester.name, semester.academicYearName)}
                  </option>
                ))}
              </Select>
            </Field>
            <NavigationSubmitButton variant="secondary" pendingText="Memuat...">
              Tampilkan
            </NavigationSubmitButton>
          </form>
        </CardContent>
      </Card>

      {scopes.length === 0 ? (
        <EmptyState
          title="Belum ada kelas-mapel untuk dinilai"
          description="Penilaian muncul dari jadwal mengajar pada semester terpilih. Pastikan jadwal dan akses guru sudah benar."
          icon={<ClipboardCheck className="h-8 w-8" />}
          action={
            hasPermission(user.roles, "manage:jadwal") ? (
              <Link href="/jadwal" className={buttonVariants()}>
                <Plus className="h-4 w-4" />
                Kelola Jadwal
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <ClipboardList className="h-4 w-4" />
            Daftar Kelas-Mapel
            <Badge variant="neutral">{scopes.length}</Badge>
          </h2>
          <Table containerClassName={TABLE_SCROLL_CLASS}>
            <TableHeader sticky>
              <TableRow>
                <TableHead>Kelas</TableHead>
                <TableHead>Mapel</TableHead>
                <TableHead>Guru</TableHead>
                <TableHead>Asesmen</TableHead>
                <TableHead>Siswa</TableHead>
                <TableHead>Finalisasi</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {scopes.map((scope) => {
                const finalized =
                  scope.studentCount > 0 &&
                  scope.finalizedCount >= scope.studentCount;
                return (
                  <TableRow
                    key={`${scope.semesterId}:${scope.classId}:${scope.subjectId}`}
                  >
                    <TableCell>
                      <p className="font-medium text-slate-900">
                        {classLabel(scope)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {semesterLabel(scope.semesterName, scope.academicYearName)}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-slate-900">
                        {scope.subjectName}
                      </p>
                      <p className="text-xs text-slate-500">{scope.subjectCode}</p>
                    </TableCell>
                    <TableCell className="max-w-[220px] text-sm">
                      {scope.teacherNames || "-"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={scope.assessmentCount > 0 ? "primary" : "neutral"}>
                        {scope.assessmentCount}
                      </Badge>
                    </TableCell>
                    <TableCell>{scope.studentCount}</TableCell>
                    <TableCell>
                      <Badge variant={finalized ? "success" : "warning"}>
                        {finalized ? "Final" : "Belum final"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <Link
                          href={`/nilai/${scope.classId}/${scope.subjectId}?semesterId=${scope.semesterId}`}
                          className={buttonVariants({ variant: "secondary", size: "sm" })}
                        >
                          Buka Nilai
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
