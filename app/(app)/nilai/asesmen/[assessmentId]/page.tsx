import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ClipboardCheck, Users } from "lucide-react";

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
import { Input, Textarea } from "@/components/ui/form";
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
import { getAssessmentDetail } from "@/data-access/grading";
import {
  ASSESSMENT_MODE_LABELS,
  ASSESSMENT_STATUS_LABELS,
} from "@/db/schema/enums";
import { requirePagePermission } from "@/lib/dal";
import { formatShortDateId } from "@/lib/date";
import { classLabel, semesterLabel } from "@/lib/utils";
import { saveGrades } from "../../actions";

export const metadata: Metadata = { title: "Input Nilai Asesmen" };
export const dynamic = "force-dynamic";

type Params = Promise<{ assessmentId: string }>;

export default async function AssessmentGradePage({
  params,
}: {
  params: Params;
}) {
  const { assessmentId } = await params;
  const user = await requirePagePermission("read:nilai_own");
  const detail = await getAssessmentDetail(assessmentId, user);

  const entryByStudent = new Map(
    detail.entries.map((entry) => [entry.studentId, entry]),
  );
  const gradedCount = detail.entries.filter(
    (entry) => entry.score !== null,
  ).length;
  const backHref = `/nilai/${detail.assessment.classId}/${detail.assessment.subjectId}?semesterId=${detail.assessment.semesterId}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={detail.assessment.title}
        description={`${detail.assessment.categoryName} · ${
          ASSESSMENT_MODE_LABELS[detail.assessment.mode]
        } · ${classLabel(detail.context)} · ${semesterLabel(
          detail.context.semesterName,
          detail.context.academicYearName,
        )}`}
        actions={
          <Link href={backHref} className={buttonVariants({ variant: "secondary" })}>
            <ArrowLeft className="h-4 w-4" />
            Kembali
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Siswa"
          value={detail.students.length}
          hint="Siswa aktif di kelas"
          icon={<Users className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Sudah dinilai"
          value={`${gradedCount}/${detail.students.length}`}
          hint="Nilai terisi"
          icon={<ClipboardCheck className="h-5 w-5" />}
        />
        <StatCard
          label="Nilai maksimum"
          value={detail.assessment.maxScore}
          hint={
            detail.assessment.date
              ? formatShortDateId(detail.assessment.date)
              : "Tanpa tanggal"
          }
          icon={<ClipboardCheck className="h-5 w-5" />}
        />
      </div>

      {!detail.editable ? (
        <Alert variant="info" title="Mode baca">
          Nilai asesmen ini tidak dapat diubah karena sudah final/terkunci atau
          Anda tidak memiliki akses mengelola kelas-mapel ini.
        </Alert>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Input Nilai</CardTitle>
          <CardDescription>
            Nilai harus berada antara 0 dan{" "}
            {detail.assessment.maxScore}. Kosongkan bila belum dinilai.
            {detail.assessment.weight !== null
              ? ` Bobot internal asesmen: ${detail.assessment.weight}.`
              : " Bobot internal: sama dengan asesmen lain."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ActionForm
            action={saveGrades}
            submitLabel="Simpan Nilai"
            pendingText="Menyimpan..."
            readOnly={!detail.editable}
          >
            <input type="hidden" name="assessmentId" value={detail.assessment.id} />
            <input type="hidden" name="semesterId" value={detail.assessment.semesterId} />
            <input type="hidden" name="classId" value={detail.assessment.classId} />
            <input type="hidden" name="subjectId" value={detail.assessment.subjectId} />

            <Table
              containerClassName={TABLE_SCROLL_CLASS}
              className="min-w-0 sm:min-w-[560px]"
            >
              <TableHeader sticky>
                <TableRow>
                  <TableHead className="sticky left-0 z-20 bg-slate-50">
                    Siswa
                  </TableHead>
                  <TableHead>Nilai</TableHead>
                  <TableHead className="hidden sm:table-cell">Catatan</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.students.map((student) => {
                  const entry = entryByStudent.get(student.id);
                  const normalized =
                    entry?.score !== null && entry?.score !== undefined
                      ? (entry.score / detail.assessment.maxScore) * 100
                      : null;
                  const belowKktp =
                    normalized !== null &&
                    detail.kktp !== null &&
                    normalized < detail.kktp;
                  return (
                    <TableRow key={student.id}>
                      <TableCell className="sticky left-0 z-10 bg-white">
                        <p className="font-medium text-slate-900">
                          {student.name}
                        </p>
                        <p className="font-mono text-xs tabular-nums text-slate-500">
                          {student.nisn}
                        </p>
                      </TableCell>
                      <TableCell
                        className={
                          belowKktp
                            ? "w-32 bg-rose-50/60 font-semibold text-rose-700"
                            : "w-32"
                        }
                      >
                        <Input
                          id={`score_${student.id}`}
                          name={`score_${student.id}`}
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={detail.assessment.maxScore}
                          step="0.01"
                          defaultValue={entry?.score ?? ""}
                          disabled={!detail.editable}
                          aria-label={`Nilai ${student.name}`}
                          className="tabular-nums"
                        />
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Textarea
                          id={`note_${student.id}`}
                          name={`note_${student.id}`}
                          defaultValue={entry?.note ?? ""}
                          placeholder="Opsional"
                          disabled={!detail.editable}
                          className="min-h-16"
                        />
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            entry?.score !== null && entry?.score !== undefined
                              ? "success"
                              : "neutral"
                          }
                        >
                          {entry?.score !== null && entry?.score !== undefined
                            ? "Terisi"
                            : "Kosong"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </ActionForm>
        </CardContent>
      </Card>

      <div className="text-sm text-slate-500">
        Status asesmen:{" "}
        <Badge
          variant={
            detail.assessment.status === "LOCKED"
              ? "danger"
              : detail.assessment.status === "SUBMITTED"
                ? "success"
                : "neutral"
          }
        >
          {ASSESSMENT_STATUS_LABELS[detail.assessment.status]}
        </Badge>
      </div>
    </div>
  );
}
