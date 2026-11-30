import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ClipboardCheck,
  ClipboardList,
  Download,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";

import { AssessmentFields } from "@/components/domain/assessment-fields";
import { ActionForm } from "@/components/ui/action-form";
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
import { Field, Input } from "@/components/ui/form";
import { ModalForm } from "@/components/ui/modal-form";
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
  getClassSubjectGradeSummary,
  listAssessmentCategories,
} from "@/data-access/grading";
import { getActiveSemester, listSemesters } from "@/data-access/master";
import {
  ASSESSMENT_MODE_LABELS,
  ASSESSMENT_STATUS_LABELS,
  ATTENDANCE_POLICY_LABELS,
  FINAL_GRADE_STATUS_LABELS,
} from "@/db/schema/enums";
import { requirePagePermission } from "@/lib/dal";
import { formatShortDateId } from "@/lib/date";
import { isAdmin, hasPermission } from "@/lib/permissions";
import { classLabel, semesterLabel } from "@/lib/utils";
import {
  deleteAssessment,
  finalizeGrades,
  lockGrades,
  saveAssessment,
  unlockGrades,
} from "../../actions";

export const metadata: Metadata = { title: "Nilai Kelas-Mapel" };
export const dynamic = "force-dynamic";

type Params = Promise<{ classId: string; subjectId: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function scoreText(value: number | null) {
  if (value === null) return "-";
  return Number(value.toFixed(2)).toString();
}

export default async function GradingScopePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { classId, subjectId } = await params;
  const query = await searchParams;
  const user = await requirePagePermission("read:nilai_own");

  const semesters = await listSemesters();
  const activeSemester = await getActiveSemester();
  const selectedSemester =
    semesters.find((row) => row.id === query.semesterId) ??
    semesters.find((row) => row.id === activeSemester?.id) ??
    semesters[0] ??
    null;

  if (!selectedSemester) {
    return (
      <Alert variant="warning">
        Belum ada semester. Lengkapi tahun ajaran dan semester terlebih dahulu.
      </Alert>
    );
  }

  const summary = await getClassSubjectGradeSummary(
    {
      semesterId: selectedSemester.id,
      classId,
      subjectId,
    },
    user,
  );
  const categories = await listAssessmentCategories();
  const backHref = `/nilai?semesterId=${selectedSemester.id}`;
  const returnTo = `${backHref}`;
  const editable =
    summary.canManage &&
    summary.overallStatus !== "FINAL" &&
    summary.overallStatus !== "LOCKED";
  const canExportFinal =
    summary.overallStatus === "FINAL" || summary.overallStatus === "LOCKED";
  const allComplete =
    summary.students.length > 0 &&
    summary.completeCount === summary.students.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${summary.context.subjectName} · ${classLabel(summary.context)}`}
        description={`${semesterLabel(
          summary.context.semesterName,
          summary.context.academicYearName,
        )}. Nilai akhir dihitung dari absensi, asesmen formatif, dan asesmen sumatif.`}
        actions={
          <>
            {canExportFinal ? (
              <a
                href={`/nilai/${classId}/${subjectId}/export?semesterId=${selectedSemester.id}`}
                className={buttonVariants({ variant: "secondary" })}
                title="Unduh nilai akhir yang sudah difinalisasi (.xlsx)"
              >
                <Download className="h-4 w-4" />
                Unduh Nilai Akhir
              </a>
            ) : null}
            <Link href={backHref} className={buttonVariants({ variant: "secondary" })}>
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </Link>
            {editable && categories.length > 0 ? (
              <ModalForm
                action={saveAssessment}
                returnTo={returnTo}
                triggerLabel="Tambah Asesmen"
                triggerIcon={<Plus className="h-4 w-4" />}
                title="Tambah Asesmen"
                description="Pilih mode formatif atau sumatif, kategori, dan judul asesmen."
                submitLabel="Tambah Asesmen"
                size="lg"
              >
                <AssessmentFields
                  classId={classId}
                  subjectId={subjectId}
                  semesterId={selectedSemester.id}
                  categories={categories}
                />
              </ModalForm>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Siswa aktif"
          value={summary.students.length}
          hint={`${summary.totalSessions} sesi/jurnal`}
          icon={<Users className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Asesmen"
          value={summary.assessments.length}
          hint={
            summary.schemeInfo.isDefault
              ? "Skema default"
              : "Skema tersimpan"
          }
          icon={<ClipboardList className="h-5 w-5" />}
        />
        <StatCard
          label="Nilai lengkap"
          value={`${summary.completeCount}/${summary.students.length}`}
          hint="Siap difinalisasi"
          icon={<ClipboardCheck className="h-5 w-5" />}
          tone={allComplete ? "success" : "warning"}
        />
        <StatCard
          label="Status rapor"
          value={
            summary.overallStatus === "NONE"
              ? "Belum ada"
              : FINAL_GRADE_STATUS_LABELS[summary.overallStatus]
          }
          hint={`${summary.finalCount} final · ${summary.lockedCount} terkunci`}
          icon={
            summary.overallStatus === "LOCKED" ? (
              <Lock className="h-5 w-5" />
            ) : (
              <ClipboardCheck className="h-5 w-5" />
            )
          }
          tone={summary.overallStatus === "LOCKED" ? "danger" : "neutral"}
        />
      </div>

      {summary.schemeInfo.isDefault ? (
        <Alert variant="warning" title="Skema penilaian belum diatur">
          Sementara memakai default: absensi 10%, formatif 40%, sumatif 50%,
          dan hanya alpa yang mengurangi nilai kehadiran.
          {hasPermission(user.roles, "manage:grading_scheme") ? (
            <span>
              {" "}
              <Link href="/nilai/skema" className="font-medium underline">
                Atur skema
              </Link>
            </span>
          ) : null}
        </Alert>
      ) : null}

      {!editable && summary.overallStatus !== "NONE" ? (
        <Alert variant={summary.overallStatus === "LOCKED" ? "danger" : "info"}>
          Nilai kelas-mapel ini sudah{" "}
          {summary.overallStatus === "LOCKED" ? "dikunci" : "difinalisasi"}.
          Perubahan asesmen dan nilai dibuka hanya oleh Admin.
        </Alert>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardCheck className="h-4 w-4 text-indigo-500" />
            Skema Penilaian
          </CardTitle>
          <CardDescription>
            Bobot berlaku untuk semua siswa pada mapel ini di semester terpilih.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Absensi</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {summary.schemeInfo.scheme.attendanceWeight}%
              </p>
              <p className="text-xs text-slate-500">
                {ATTENDANCE_POLICY_LABELS[summary.schemeInfo.scheme.attendancePolicy]}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Formatif</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {summary.schemeInfo.scheme.formativeWeight}%
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Sumatif</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {summary.schemeInfo.scheme.summativeWeight}%
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Pembulatan</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {summary.schemeInfo.scheme.rounding} desimal
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {summary.assessments.length === 0 ? (
        <EmptyState
          title="Belum ada asesmen"
          description="Tambahkan asesmen formatif atau sumatif, lalu isi nilai siswa."
          icon={<ClipboardList className="h-8 w-8" />}
          action={
            editable && categories.length > 0 ? (
              <ModalForm
                action={saveAssessment}
                returnTo={returnTo}
                triggerLabel="Tambah Asesmen"
                triggerIcon={<Plus className="h-4 w-4" />}
                title="Tambah Asesmen"
                description="Pilih mode formatif atau sumatif, kategori, dan judul asesmen."
                submitLabel="Tambah Asesmen"
                size="lg"
              >
                <AssessmentFields
                  classId={classId}
                  subjectId={subjectId}
                  semesterId={selectedSemester.id}
                  categories={categories}
                />
              </ModalForm>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <ClipboardList className="h-4 w-4" />
            Daftar Asesmen
            <Badge variant="neutral">{summary.assessments.length}</Badge>
          </h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mode</TableHead>
                <TableHead>Asesmen</TableHead>
                <TableHead>Tanggal</TableHead>
                <TableHead>Maks</TableHead>
                <TableHead>Bobot</TableHead>
                <TableHead>Progres</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.assessments.map((assessment) => {
                const gradedCount = Math.min(
                  assessment.gradedCount,
                  assessment.studentCount,
                );
                return (
                <TableRow key={assessment.id}>
                  <TableCell>
                    <Badge
                      variant={assessment.mode === "FORMATIF" ? "info" : "primary"}
                    >
                      {ASSESSMENT_MODE_LABELS[assessment.mode]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-slate-900">
                      {assessment.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {assessment.categoryName}
                    </p>
                  </TableCell>
                  <TableCell>
                    {assessment.date ? formatShortDateId(assessment.date) : "-"}
                  </TableCell>
                  <TableCell>{scoreText(assessment.maxScore)}</TableCell>
                  <TableCell>
                    {assessment.weight === null
                      ? "Sama"
                      : scoreText(assessment.weight)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        gradedCount >= assessment.studentCount
                          ? "success"
                          : "warning"
                      }
                    >
                      {gradedCount}/{assessment.studentCount}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        assessment.status === "LOCKED"
                          ? "danger"
                          : assessment.status === "SUBMITTED"
                            ? "success"
                            : "neutral"
                      }
                    >
                      {ASSESSMENT_STATUS_LABELS[assessment.status]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-1">
                      <Link
                        href={`/nilai/asesmen/${assessment.id}`}
                        className={buttonVariants({ variant: "secondary", size: "sm" })}
                      >
                        Input Nilai
                      </Link>
                      {editable ? (
                        <>
                          <ModalForm
                            action={saveAssessment}
                            returnTo={returnTo}
                            triggerLabel="Ubah"
                            triggerIcon={<Pencil className="h-3.5 w-3.5" />}
                            triggerVariant="ghost"
                            triggerSize="sm"
                            title={`Ubah Asesmen · ${assessment.title}`}
                            description="Perbarui mode, kategori, judul, atau bobot asesmen."
                            submitLabel="Simpan Perubahan"
                            size="lg"
                          >
                            <AssessmentFields
                              classId={classId}
                              subjectId={subjectId}
                              semesterId={selectedSemester.id}
                              categories={categories}
                              assessment={assessment}
                            />
                          </ModalForm>
                          <form action={deleteAssessment}>
                            <input type="hidden" name="id" value={assessment.id} />
                            <input type="hidden" name="semesterId" value={selectedSemester.id} />
                            <input type="hidden" name="classId" value={classId} />
                            <input type="hidden" name="subjectId" value={subjectId} />
                            <input type="hidden" name="returnTo" value={returnTo} />
                            <ConfirmSubmit
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              message={`Hapus asesmen ${assessment.title} beserta nilainya?`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Hapus
                            </ConfirmSubmit>
                          </form>
                        </>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-indigo-500" />
            Rekap Nilai Siswa
          </CardTitle>
          <CardDescription>
            Nilai formatif dan sumatif adalah rata-rata berbobot asesmen. Nilai
            absensi mengikuti kebijakan skema.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summary.rows.length === 0 ? (
            <p className="text-sm text-slate-500">
              Belum ada siswa aktif pada kelas ini.
            </p>
          ) : (
            <Table containerClassName={TABLE_SCROLL_CLASS}>
              <TableHeader sticky>
                <TableRow>
                  <TableHead>Siswa</TableHead>
                  <TableHead>Formatif</TableHead>
                  <TableHead>Sumatif</TableHead>
                  <TableHead>Absensi</TableHead>
                  <TableHead>Nilai akhir</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Keterangan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.rows.map((row) => {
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
                      <TableCell>
                        <p className="font-medium text-slate-900">
                          {row.studentName}
                        </p>
                        <p className="text-xs text-slate-500">{row.nisn}</p>
                      </TableCell>
                      <TableCell>{scoreText(row.formativeScore)}</TableCell>
                      <TableCell>{scoreText(row.summativeScore)}</TableCell>
                      <TableCell>
                        <p>{scoreText(row.attendanceScore)}</p>
                        <p className="text-xs text-slate-500">
                          H {present} · A {row.attendance.alpa} · S{" "}
                          {row.attendance.sakit} · I {row.attendance.izin}
                        </p>
                      </TableCell>
                      <TableCell className="font-semibold text-slate-900">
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
                            {FINAL_GRADE_STATUS_LABELS[row.finalStatus]}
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
        </CardContent>
      </Card>

      {summary.canFinalize ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              {summary.overallStatus === "LOCKED" ? (
                <Lock className="h-4 w-4 text-red-500" />
              ) : summary.overallStatus === "FINAL" ? (
                <Lock className="h-4 w-4 text-indigo-500" />
              ) : (
                <ClipboardCheck className="h-4 w-4 text-indigo-500" />
              )}
              Finalisasi Nilai
            </CardTitle>
            <CardDescription>
              Finalisasi menyimpan snapshot nilai rapor. Setelah final, data
              tidak dapat diubah sampai dibuka kembali oleh Admin.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!allComplete ? (
              <Alert variant="warning" title="Nilai belum lengkap">
                {summary.students.length - summary.completeCount} siswa masih
                memiliki komponen kosong. Lengkapi semua asesmen dan pastikan
                ada jurnal untuk komponen absensi.
              </Alert>
            ) : null}

            {summary.overallStatus === "LOCKED" ? (
              isAdmin(user.roles) ? (
                <ActionForm
                  action={unlockGrades}
                  submitLabel="Buka Kunci Nilai"
                  pendingText="Membuka..."
                >
                  <input type="hidden" name="semesterId" value={selectedSemester.id} />
                  <input type="hidden" name="classId" value={classId} />
                  <input type="hidden" name="subjectId" value={subjectId} />
                  <Field label="Alasan unlock" htmlFor="reason" required>
                    <Input
                      id="reason"
                      name="reason"
                      placeholder="Contoh: perbaikan nilai setelah rapat"
                      required
                    />
                  </Field>
                </ActionForm>
              ) : (
                <Alert variant="danger">
                  Nilai sudah terkunci. Hubungi Admin untuk membuka kunci.
                </Alert>
              )
            ) : summary.overallStatus === "FINAL" ? (
              <ActionForm
                action={lockGrades}
                submitLabel="Kunci Nilai"
                pendingText="Mengunci..."
              >
                <input type="hidden" name="semesterId" value={selectedSemester.id} />
                <input type="hidden" name="classId" value={classId} />
                <input type="hidden" name="subjectId" value={subjectId} />
              </ActionForm>
            ) : allComplete ? (
              <ActionForm
                action={finalizeGrades}
                submitLabel="Finalisasi Nilai"
                pendingText="Memfinalisasi..."
              >
                <input type="hidden" name="semesterId" value={selectedSemester.id} />
                <input type="hidden" name="classId" value={classId} />
                <input type="hidden" name="subjectId" value={subjectId} />
              </ActionForm>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
