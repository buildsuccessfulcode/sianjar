import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Info } from "lucide-react";

import { AttendanceForm } from "@/components/domain/attendance-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { listStudentsInClass } from "@/data-access/master";
import { getJournalById } from "@/data-access/journals";
import { getJournalFormContext } from "@/data-access/schedules";
import { formatDateId, todayInJakarta } from "@/lib/date";
import { requirePagePermission } from "@/lib/dal";
import { isAdmin } from "@/lib/permissions";
import { classLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "Isi Jurnal" };
export const dynamic = "force-dynamic";

export default async function JournalFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ scheduleId: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await requirePagePermission("create:jurnal_own");
  const { scheduleId } = await params;
  const query = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(query.date ?? "")
    ? (query.date as string)
    : todayInJakarta();

  let context;
  try {
    context = await getJournalFormContext(scheduleId, date);
  } catch {
    notFound();
  }

  if (!context) notFound();

  const { schedule, journal } = context;
  if (!isAdmin(user.roles) && schedule.teacherId !== user.id) {
    redirect("/dashboard");
  }

  const [students, detail] = await Promise.all([
    listStudentsInClass(schedule.classId, schedule.academicYearId),
    journal ? getJournalById(journal.id) : Promise.resolve(null),
  ]);

  const className = classLabel({
    gradeLevel: schedule.gradeLevel,
    section: schedule.section,
    departmentCode: schedule.departmentCode,
  });
  const dateLabel = formatDateId(date);
  const periodText = `Jam ${schedule.periodStart}–${schedule.periodEnd}`;

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Jurnal — ${schedule.subjectName}`}
        description={`${className} · ${dateLabel} · ${periodText}`}
      />

      {journal ? (
        <Alert variant="info" title="Mode edit">
          Jurnal untuk pertemuan ini sudah ada. Perubahan akan mengganti isi
          jurnal dan absensi.
        </Alert>
      ) : (
        <Alert variant="info">
          <span className="flex items-center gap-2">
            <Info className="h-4 w-4" />
            Semua siswa dianggap hadir kecuali kamu mengubah statusnya.
          </span>
        </Alert>
      )}

      <div className="flex flex-wrap gap-2">
        <Badge variant="primary">{schedule.teacherName}</Badge>
        <Badge variant="neutral">
          {schedule.semesterName} {schedule.academicYearName}
        </Badge>
        {schedule.room ? (
          <Badge variant="neutral">{schedule.room}</Badge>
        ) : null}
      </div>

      <Card>
        <CardContent className="p-4 pt-4 sm:p-6 sm:pt-6">
          <AttendanceForm
            scheduleId={schedule.id}
            date={date}
            subjectName={schedule.subjectName}
            className={className}
            dateLabel={dateLabel}
            periodText={periodText}
            hasBottomNav
            material={journal?.material}
            activity={journal?.activity}
            notes={journal?.notes ?? undefined}
            students={students}
            initialAttendance={detail?.attendance ?? []}
          />
        </CardContent>
      </Card>
    </div>
  );
}
