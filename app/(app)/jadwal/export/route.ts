import { auth } from "@/lib/auth";
import { listClasses, listSemesters } from "@/data-access/master";
import { listSchedules } from "@/data-access/schedules";
import { listSemesterDays } from "@/data-access/semester-days";
import { listTimeSlots } from "@/data-access/time-slots";
import { buildScheduleTimetableWorkbook } from "@/lib/excel/schedule-timetable";
import { hasPermission } from "@/lib/permissions";
import { uuidSchema } from "@/lib/validators/common";
import type { Role } from "@/db/schema/enums";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const roles = (session.user.roles ?? []) as Role[];
  if (!hasPermission(roles, "manage:jadwal")) {
    return new Response("Forbidden", { status: 403 });
  }

  const semesterId = new URL(request.url).searchParams.get("semesterId") ?? "";
  if (!uuidSchema.safeParse(semesterId).success) {
    return new Response("Semester tidak valid.", { status: 400 });
  }

  const semesters = await listSemesters();
  const semester = semesters.find((row) => row.id === semesterId);
  if (!semester) {
    return new Response("Semester tidak ditemukan.", { status: 404 });
  }

  const [classes, days, timeSlots, schedules] = await Promise.all([
    listClasses(semester.academicYearId),
    listSemesterDays(semester.id),
    listTimeSlots(semester.id),
    listSchedules({ semesterId: semester.id }),
  ]);

  const activeDays = days
    .filter((day) => day.isActive)
    .map((day) => day.dayOfWeek);

  if (classes.length === 0 || timeSlots.length === 0) {
    return new Response(
      "Belum ada kelas atau susunan jam pada semester ini untuk diekspor.",
      { status: 409 },
    );
  }

  const file = await buildScheduleTimetableWorkbook(
    {
      semester: {
        name: semester.name,
        academicYearName: semester.academicYearName,
      },
      classes: classes.map((row) => ({
        id: row.id,
        gradeLevel: row.gradeLevel,
        section: row.section,
        departmentCode: row.departmentCode,
      })),
      activeDays,
      timeSlots: timeSlots.map((slot) => ({
        id: slot.id,
        dayOfWeek: slot.dayOfWeek,
        label: slot.label,
        kind: slot.kind,
        periodNumber: slot.periodNumber,
        startTime: slot.startTime,
        endTime: slot.endTime,
      })),
      schedules: schedules.map((row) => ({
        classId: row.classId,
        dayOfWeek: row.dayOfWeek,
        periodStart: row.periodStart,
        periodEnd: row.periodEnd,
        subjectCode: row.subjectCode,
        subjectName: row.subjectName,
        teacherName: row.teacherName,
      })),
    },
    { generatedAt: new Date() },
  );

  const filename = [
    "jadwal",
    slugify(semester.name),
    slugify(semester.academicYearName),
  ]
    .filter(Boolean)
    .join("-");

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
      "Content-Length": String(file.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
