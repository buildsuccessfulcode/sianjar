import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck2,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  GraduationCap,
  NotebookPen,
  Plus,
  Users,
} from "lucide-react";

import { MonitoringUnfilledList } from "@/components/domain/monitoring-unfilled-list";
import { ScheduleCard } from "@/components/domain/schedule-card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { dayOfWeekFromDate, formatDateId, todayInJakarta } from "@/lib/date";
import { getCurrentUser } from "@/lib/dal";
import {
  getActiveAcademicYear,
  getActiveSemester,
  listClasses,
} from "@/data-access/master";
import {
  countJournalsInRange,
  getCalendarEventForDate,
} from "@/data-access/calendar";
import { markDateHoliday } from "@/app/(app)/kalender-akademik/actions";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import {
  getTodaySchedulesForTeacher,
  listDaySchedulesForMonitoring,
} from "@/data-access/schedules";
import { listTimeSlots } from "@/data-access/time-slots";
import { hasPermission, hasRole } from "@/lib/permissions";
import { classLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const today = todayInJakarta();
  const todayDay = dayOfWeekFromDate(today);
  const activeYear = await getActiveAcademicYear();
  const activeSemester = await getActiveSemester();
  const todayTimeSlots = activeSemester
    ? (await listTimeSlots(activeSemester.id)).filter(
        (slot) => slot.dayOfWeek === todayDay,
      )
    : [];
  const timeRangeFor = (periodStart: number, periodEnd: number) => {
    const start = todayTimeSlots.find(
      (slot) => slot.kind === "LESSON" && slot.periodNumber === periodStart,
    );
    const end = todayTimeSlots.find(
      (slot) => slot.kind === "LESSON" && slot.periodNumber === periodEnd,
    );
    if (!start || !end) return null;
    return `${start.startTime.slice(0, 5)}–${end.endTime.slice(0, 5)}`;
  };

  const isTeacher = hasRole(user.roles, "GURU");
  const isMonitor = hasPermission(user.roles, "read:jurnal_all");
  const holiday = activeSemester
    ? await getCalendarEventForDate(activeSemester.id, today, {
        affectsJournalOnly: true,
      })
    : null;
  const canMarkHoliday = hasPermission(
    user.roles,
    "manage:kalender_akademik",
  );
  const holidayJournalCount =
    canMarkHoliday && activeSemester && !holiday
      ? await countJournalsInRange(activeSemester.id, today, today)
      : 0;

  const teacherData =
    isTeacher && activeSemester
      ? await getTodaySchedulesForTeacher(user.id, today)
      : null;

  const monitoringRows =
    isMonitor && activeSemester
      ? await listDaySchedulesForMonitoring(activeSemester.id, today)
      : [];

  const filled = monitoringRows.filter((row) => row.journalId).length;
  const unfilled = monitoringRows.filter((row) => !row.journalId);
  const coverage =
    monitoringRows.length > 0
      ? Math.round((filled / monitoringRows.length) * 100)
      : 0;

  const canManageMaster = hasPermission(user.roles, "manage:master_data");
  const classes =
    isMonitor && activeYear ? await listClasses(activeYear.id) : [];
  const totalStudents = classes.reduce(
    (total, row) => total + row.studentCount,
    0,
  );

  const firstName = user.name?.split(" ")[0] ?? "Pengguna";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Halo, ${firstName}`}
        description={formatDateId(today)}
        actions={
          isTeacher ? (
            <>
              <Link
                href="/jadwal"
                className={buttonVariants({ variant: "secondary" })}
              >
                <CalendarDays className="h-4 w-4" />
                Kalender Mingguan
              </Link>
              <Link
                href="/jurnal"
                className={buttonVariants({ variant: "secondary" })}
              >
                <NotebookPen className="h-4 w-4" />
                Riwayat Jurnal
              </Link>
            </>
          ) : (
            <Link
              href="/jurnal"
              className={buttonVariants({ variant: "secondary" })}
            >
              <ClipboardList className="h-4 w-4" />
              Monitoring Jurnal
            </Link>
          )
        }
      />

      {!activeSemester ? (
        <Alert variant="warning" title="Belum ada semester aktif">
          {hasPermission(user.roles, "manage:master_data") ? (
            <span>
              Aktifkan tahun ajaran dan semester terlebih dahulu di{" "}
              <Link
                href="/admin/tahun-ajaran"
                className="font-semibold underline"
              >
                menu Tahun Ajaran
              </Link>
              .
            </span>
          ) : (
            "Hubungi Admin untuk mengaktifkan semester."
          )}
        </Alert>
      ) : null}

      {holiday ? (
        <Alert variant="info" title={`Hari libur: ${holiday.name}`}>
          Monitoring jurnal tidak dihitung pada tanggal ini. Jurnal yang sudah
          ada tetap tersimpan dan masuk rekap absensi.
        </Alert>
      ) : null}

      {isTeacher ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Zona 1
              </p>
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                Jadwal Mengajar Saya Hari Ini
              </h2>
            </div>
            {teacherData?.semester ? (
              <Badge variant="primary">
                {teacherData.semester.name} {teacherData.semester.academicYearName}
              </Badge>
            ) : null}
          </div>

          {!activeSemester ? null : teacherData &&
            teacherData.schedules.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {teacherData.schedules.map((schedule) => (
                <ScheduleCard
                  key={schedule.id}
                  scheduleId={schedule.id}
                  date={today}
                  subjectName={schedule.subjectName}
                  className={classLabel({
                    gradeLevel: schedule.gradeLevel,
                    section: schedule.section,
                    departmentCode: schedule.departmentCode,
                  })}
                  periodStart={schedule.periodStart}
                  periodEnd={schedule.periodEnd}
                  timeRange={timeRangeFor(
                    schedule.periodStart,
                    schedule.periodEnd,
                  )}
                  room={schedule.room}
                  journalId={schedule.journalId}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Belum ada jadwal hari ini"
              description="Selamat beristirahat. Jadwal mengajar akan tampil di sini."
              icon={<CalendarCheck2 className="h-8 w-8" />}
            />
          )}
        </section>
      ) : null}

      {isMonitor ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {isTeacher ? (
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Zona 2
                </p>
              ) : null}
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                Monitoring Coverage Sekolah Hari Ini
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">
                {activeSemester
                  ? `${activeSemester.name} ${activeSemester.academicYearName}`
                  : "Semester belum aktif"}
              </Badge>
              {canMarkHoliday && activeSemester && !holiday ? (
                <form action={markDateHoliday}>
                  <input
                    type="hidden"
                    name="semesterId"
                    value={activeSemester.id}
                  />
                  <input type="hidden" name="date" value={today} />
                  <input type="hidden" name="name" value="Hari libur" />
                  <input type="hidden" name="returnTo" value="/dashboard" />
                  <ConfirmSubmit
                    confirmVariant="primary"
                    confirmLabel="Ya, tandai libur"
                    pendingText="Menandai..."
                    title="Tandai hari ini libur?"
                    message={`Monitoring hari ini akan dikecualikan.${
                      holidayJournalCount > 0
                        ? ` Terdapat ${holidayJournalCount} jurnal hari ini; jurnal tetap tersimpan dan dihitung pada rekap.`
                        : ""
                    }`}
                    className="h-8"
                  >
                    Tandai Libur
                  </ConfirmSubmit>
                </form>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Slot"
              value={monitoringRows.length}
              icon={<CalendarCheck2 className="h-5 w-5" />}
            />
            <StatCard
              label="Sudah Diisi"
              value={filled}
              tone="success"
              icon={<CircleCheck className="h-5 w-5" />}
            />
            <StatCard
              label="Belum Diisi"
              value={holiday ? "—" : unfilled.length}
              tone="danger"
              icon={<CircleAlert className="h-5 w-5" />}
            />
            <StatCard
              label="Coverage"
              value={holiday ? "N/A" : `${coverage}%`}
              tone={holiday ? "neutral" : "primary"}
              icon={<ClipboardList className="h-5 w-5" />}
            />
          </div>

          {!holiday ? (
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">Slot belum diisi</CardTitle>
                  <CardDescription>
                    Tindak lanjuti guru yang belum mengisi jurnal.
                  </CardDescription>
                </div>
                <Link
                  href="/jurnal"
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  Lihat semua
                </Link>
              </CardHeader>
              <CardContent>
                {unfilled.length === 0 ? (
                  <Alert variant="success">
                    Semua slot hari ini sudah diisi. Kerja bagus.
                  </Alert>
                ) : (
                  <MonitoringUnfilledList
                    rows={unfilled.map((row) => ({
                      id: row.id,
                      teacherName: row.teacherName,
                      subjectName: row.subjectName,
                      className: classLabel({
                        gradeLevel: row.gradeLevel,
                        section: row.section,
                        departmentCode: row.departmentCode,
                      }),
                      periodStart: row.periodStart,
                      periodEnd: row.periodEnd,
                    }))}
                  />
                )}
              </CardContent>
            </Card>
          ) : null}
        </section>
      ) : null}

      {activeYear && isMonitor ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Ringkasan Sekolah · {activeYear.name}
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              label="Kelas"
              value={classes.length}
              icon={<GraduationCap className="h-5 w-5" />}
            />
            <StatCard
              label="Siswa Terdaftar"
              value={totalStudents}
              icon={<Users className="h-5 w-5" />}
            />
            {canManageMaster ? (
              <Link
                href="/admin/siswa"
                className="rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/50 p-5 text-sm font-medium text-indigo-700 transition hover:bg-indigo-50"
              >
                <span className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Kelola data siswa
                </span>
                <span className="mt-1 block text-xs font-normal text-indigo-600/80">
                  Tambah siswa dan atur enrollment kelas.
                </span>
              </Link>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
