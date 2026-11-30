import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, Pencil, Settings2 } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { ModalForm } from "@/components/ui/modal-form";
import { NavigationSubmitButton } from "@/components/ui/navigation-submit-button";
import { PageHeader } from "@/components/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  listGradingSubjects,
  type GradingSubjectRow,
} from "@/data-access/grading";
import { getActiveSemester, listSemesters } from "@/data-access/master";
import { ATTENDANCE_POLICY_LABELS } from "@/db/schema/enums";
import { requirePagePermission } from "@/lib/dal";
import { semesterLabel } from "@/lib/utils";
import { deleteGradingSchemeAction, saveGradingScheme } from "../actions";

export const metadata: Metadata = { title: "Skema Nilai" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function SchemeFields({
  semesterId,
  subject,
}: {
  semesterId: string;
  subject: GradingSubjectRow;
}) {
  return (
    <>
      <input type="hidden" name="semesterId" value={semesterId} />
      <input type="hidden" name="subjectId" value={subject.id} />
      <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm">
        <p className="font-medium text-slate-900">
          {subject.code} · {subject.name}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Total bobot absensi + formatif + sumatif harus tepat 100%.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Bobot absensi (%)" htmlFor="attendanceWeight" required>
          <Input
            id="attendanceWeight"
            name="attendanceWeight"
            type="number"
            min={0}
            max={100}
            step="0.01"
            defaultValue={subject.attendanceWeight}
            required
          />
        </Field>
        <Field label="Bobot formatif (%)" htmlFor="formativeWeight" required>
          <Input
            id="formativeWeight"
            name="formativeWeight"
            type="number"
            min={0}
            max={100}
            step="0.01"
            defaultValue={subject.formativeWeight}
            required
          />
        </Field>
        <Field label="Bobot sumatif (%)" htmlFor="summativeWeight" required>
          <Input
            id="summativeWeight"
            name="summativeWeight"
            type="number"
            min={0}
            max={100}
            step="0.01"
            defaultValue={subject.summativeWeight}
            required
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kebijakan absensi" htmlFor="attendancePolicy" required>
          <Select
            id="attendancePolicy"
            name="attendancePolicy"
            defaultValue={subject.attendancePolicy}
            required
          >
            <option value="ALPA_ONLY">Hanya alpa yang mengurangi</option>
            <option value="ALL_ABSENCES">Semua ketidakhadiran mengurangi</option>
          </Select>
        </Field>
        <Field label="Pembulatan" htmlFor="rounding">
          <Select
            id="rounding"
            name="rounding"
            defaultValue={String(subject.rounding)}
          >
            <option value="0">0 desimal</option>
            <option value="1">1 desimal</option>
            <option value="2">2 desimal</option>
          </Select>
        </Field>
      </div>
      <Field label="KKTP / KKM (opsional)" htmlFor="kktp">
        <Input
          id="kktp"
          name="kktp"
          type="number"
          min={0}
          max={100}
          step="0.01"
          defaultValue={subject.kktp ?? ""}
        />
      </Field>
    </>
  );
}

export default async function GradingSchemePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requirePagePermission("manage:grading_scheme");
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

  if (!selectedSemester) {
    return (
      <Alert variant="warning">
        Belum ada semester. Lengkapi tahun ajaran dan semester terlebih dahulu.
      </Alert>
    );
  }

  const subjects = await listGradingSubjects(selectedSemester.id, user);
  const returnTo = `/nilai/skema?semesterId=${selectedSemester.id}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Skema Penilaian"
        description="Atur bobot absensi, formatif, dan sumatif per mapel. Skema berlaku untuk satu semester."
        actions={
          <Link
            href={`/nilai?semesterId=${selectedSemester.id}`}
            className={buttonVariants({ variant: "secondary" })}
          >
            <ClipboardCheck className="h-4 w-4" />
            Buka Penilaian
          </Link>
        }
      />

      <Alert variant="info" title="Kebijakan absensi">
        Default <strong>hanya alpa</strong> yang mengurangi nilai kehadiran.
        Sakit, izin, dan dispensasi tetap dicatat tetapi tidak menurunkan nilai
        akademik. Pilihan “semua ketidakhadiran mengurangi” tersedia bila
        sekolah ingin kebijakan berbeda.
      </Alert>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings2 className="h-4 w-4 text-indigo-500" />
            Pilih Semester
          </CardTitle>
          <CardDescription>
            Bobot penilaian dapat berbeda untuk setiap mapel pada semester ini.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field label="Semester" htmlFor="semesterId" className="flex-1">
              <Select
                id="semesterId"
                name="semesterId"
                defaultValue={selectedSemester.id}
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

      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          <Settings2 className="h-4 w-4" />
          Skema per Mapel
          <Badge variant="neutral">{subjects.length}</Badge>
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mapel</TableHead>
              <TableHead>Absensi</TableHead>
              <TableHead>Formatif</TableHead>
              <TableHead>Sumatif</TableHead>
              <TableHead>Kebijakan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {subjects.map((subject) => (
              <TableRow key={subject.id}>
                <TableCell>
                  <p className="font-medium text-slate-900">{subject.name}</p>
                  <p className="text-xs text-slate-500">{subject.code}</p>
                </TableCell>
                <TableCell>{subject.attendanceWeight}%</TableCell>
                <TableCell>{subject.formativeWeight}%</TableCell>
                <TableCell>{subject.summativeWeight}%</TableCell>
                <TableCell className="max-w-[240px] text-xs text-slate-500">
                  {ATTENDANCE_POLICY_LABELS[subject.attendancePolicy]}
                </TableCell>
                <TableCell>
                  <Badge variant={subject.isDefault ? "warning" : "success"}>
                    {subject.isDefault ? "Default" : "Tersimpan"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <ModalForm
                      action={saveGradingScheme}
                      returnTo={returnTo}
                      triggerLabel="Atur Bobot"
                      triggerIcon={<Pencil className="h-3.5 w-3.5" />}
                      triggerVariant="secondary"
                      triggerSize="sm"
                      title={`Skema · ${subject.name}`}
                      description="Atur bobot dan kebijakan absensi untuk mapel ini."
                      submitLabel="Simpan Skema"
                      size="lg"
                    >
                      <SchemeFields
                        semesterId={selectedSemester.id}
                        subject={subject}
                      />
                    </ModalForm>
                    {!subject.isDefault ? (
                      <form action={deleteGradingSchemeAction}>
                        <input
                          type="hidden"
                          name="semesterId"
                          value={selectedSemester.id}
                        />
                        <input
                          type="hidden"
                          name="subjectId"
                          value={subject.id}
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
                          message={`Hapus skema ${subject.name}? Skema akan kembali ke default dan hanya bisa dihapus jika belum dipakai nilai final.`}
                        >
                          Hapus
                        </ConfirmSubmit>
                      </form>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {subjects.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-slate-500">
                  Belum ada mapel aktif.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
