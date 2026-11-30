import "server-only";

import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";

import {
  academicYears,
  classes,
  classSubjects,
  departments,
  scheduleRuns,
  schedules,
  semesterDays,
  semesters,
  subjects,
  teacherSubjects,
  teachingAssignments,
  timeSlots,
  users,
} from "@/db/schema";
import { DAY_NAMES } from "@/db/schema/enums";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { generateSchedule } from "@/lib/schedule-generator/engine";
import type {
  GeneratorAssignment,
  GeneratorBusy,
  GeneratorDay,
  GeneratorStats,
  GeneratorUnscheduled,
} from "@/lib/schedule-generator/types";
import type { GenerateScheduleInput } from "@/lib/validators/schedule-generation";
import { classLabel } from "@/lib/utils";

export type ReadinessWarning = {
  level: "error" | "warning";
  code?: "NO_CAPACITY" | "DAY_NO_LESSON";
  message: string;
};

export type GenerationReadiness = {
  semester: {
    id: string;
    name: string;
    academicYearId: string;
    academicYearName: string;
    startDate: string;
    endDate: string;
  };
  activeDays: {
    dayOfWeek: number;
    label: string;
    lessonPeriods: number[];
  }[];
  totalCapacity: number;
  classes: { id: string; label: string }[];
  classDemand: {
    classId: string;
    label: string;
    required: number;
    capacity: number;
    ok: boolean;
  }[];
  teacherDemand: {
    teacherId: string;
    name: string;
    required: number;
    capacity: number;
    ok: boolean;
  }[];
  classSubjectCount: number;
  assignmentCount: number;
  warnings: ReadinessWarning[];
  ready: boolean;
};

export type ScheduleRunRow = {
  classId: string;
  classLabel: string;
  subjectId: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  dayOfWeek: number;
  periodStart: number;
  periodEnd: number;
};

export type ScheduleRunPayload = {
  options: { maxConsecutive: number; restarts: number };
  rows: ScheduleRunRow[];
  unscheduled: GeneratorUnscheduled[];
  stats: GeneratorStats;
  generatedAt: string;
};

export type ScheduleRunSummary = GeneratorStats & {
  committed?: number;
  skipped?: number;
  skippedRows?: { reason: string; row: ScheduleRunRow }[];
};

type GenerationData = {
  semester: GenerationReadiness["semester"];
  activeDays: GenerationReadiness["activeDays"];
  classes: {
    id: string;
    label: string;
    gradeLevel: number;
    section: string;
    departmentCode: string;
  }[];
  classSubjectRows: {
    id: string;
    classId: string;
    subjectId: string;
    classLabel: string;
    subjectName: string;
    weeklyPeriods: number;
  }[];
  assignmentRows: {
    id: string;
    classSubjectId: string;
    classId: string;
    subjectId: string;
    teacherId: string;
    teacherName: string;
    classLabel: string;
    subjectName: string;
    weeklyPeriods: number;
  }[];
  existingSchedules: {
    classId: string;
    subjectId: string;
    teacherId: string;
    dayOfWeek: number;
    periodStart: number;
    periodEnd: number;
  }[];
  mappedTeacherSubjects: Set<string>;
};

async function loadGenerationData(semesterId: string): Promise<GenerationData> {
  const [semester] = await getDb()
    .select({
      id: semesters.id,
      name: semesters.name,
      academicYearId: semesters.academicYearId,
      academicYearName: academicYears.name,
      startDate: semesters.startDate,
      endDate: semesters.endDate,
    })
    .from(semesters)
    .innerJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
    .where(
      and(
        eq(semesters.id, semesterId),
        isNull(semesters.deletedAt),
        isNull(academicYears.deletedAt),
      ),
    )
    .limit(1);
  if (!semester) throw new NotFoundError("Semester tidak ditemukan.");

  const [dayRows, slotRows, classRows, classSubjectRows, scheduleRows] =
    await Promise.all([
      getDb()
        .select({
          dayOfWeek: semesterDays.dayOfWeek,
          isActive: semesterDays.isActive,
        })
        .from(semesterDays)
        .where(eq(semesterDays.semesterId, semesterId))
        .orderBy(asc(semesterDays.dayOfWeek)),
      getDb()
        .select({
          dayOfWeek: timeSlots.dayOfWeek,
          periodNumber: timeSlots.periodNumber,
        })
        .from(timeSlots)
        .where(
          and(
            eq(timeSlots.semesterId, semesterId),
            eq(timeSlots.kind, "LESSON"),
          ),
        ),
      getDb()
        .select({
          id: classes.id,
          gradeLevel: classes.gradeLevel,
          section: classes.section,
          departmentCode: departments.code,
        })
        .from(classes)
        .innerJoin(departments, eq(classes.departmentId, departments.id))
        .where(
          and(
            eq(classes.academicYearId, semester.academicYearId),
            eq(classes.isActive, true),
            isNull(classes.deletedAt),
            isNull(departments.deletedAt),
          ),
        )
        .orderBy(asc(classes.gradeLevel), asc(classes.section)),
      getDb()
        .select({
          id: classSubjects.id,
          classId: classSubjects.classId,
          subjectId: classSubjects.subjectId,
          gradeLevel: classes.gradeLevel,
          section: classes.section,
          departmentCode: departments.code,
          subjectName: subjects.name,
          weeklyPeriods: classSubjects.weeklyPeriods,
        })
        .from(classSubjects)
        .innerJoin(classes, eq(classSubjects.classId, classes.id))
        .innerJoin(departments, eq(classes.departmentId, departments.id))
        .innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
        .where(
          and(
            eq(classes.academicYearId, semester.academicYearId),
            eq(classSubjects.isActive, true),
            isNull(classes.deletedAt),
            isNull(subjects.deletedAt),
          ),
        ),
      getDb()
        .select({
          classId: schedules.classId,
          subjectId: schedules.subjectId,
          teacherId: schedules.teacherId,
          dayOfWeek: schedules.dayOfWeek,
          periodStart: schedules.periodStart,
          periodEnd: schedules.periodEnd,
        })
        .from(schedules)
        .where(
          and(
            eq(schedules.semesterId, semesterId),
            eq(schedules.isActive, true),
            isNull(schedules.deletedAt),
          ),
        ),
    ]);

  const normalizedClassSubjects = classSubjectRows.map((row) => ({
    id: row.id,
    classId: row.classId,
    subjectId: row.subjectId,
    classLabel: classLabel(row),
    subjectName: row.subjectName,
    weeklyPeriods: row.weeklyPeriods,
  }));
  const classSubjectById = new Map(
    normalizedClassSubjects.map((row) => [row.id, row]),
  );

  const assignmentRows =
    normalizedClassSubjects.length > 0
      ? await getDb()
          .select({
            id: teachingAssignments.id,
            classSubjectId: teachingAssignments.classSubjectId,
            teacherId: teachingAssignments.teacherId,
            teacherName: users.name,
            weeklyPeriods: teachingAssignments.weeklyPeriods,
          })
          .from(teachingAssignments)
          .innerJoin(users, eq(teachingAssignments.teacherId, users.id))
          .where(
            inArray(
              teachingAssignments.classSubjectId,
              normalizedClassSubjects.map((row) => row.id),
            ),
          )
          .orderBy(asc(users.name))
      : [];

  const normalizedAssignments = assignmentRows
    .map((row) => {
      const subject = classSubjectById.get(row.classSubjectId);
      if (!subject) return null;
      return {
        id: row.id,
        classSubjectId: row.classSubjectId,
        classId: subject.classId,
        subjectId: subject.subjectId,
        teacherId: row.teacherId,
        teacherName: row.teacherName,
        classLabel: subject.classLabel,
        subjectName: subject.subjectName,
        weeklyPeriods: row.weeklyPeriods,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const subjectIds = [...new Set(normalizedAssignments.map((row) => row.subjectId))];
  const teacherIds = [...new Set(normalizedAssignments.map((row) => row.teacherId))];
  const mappingRows =
    subjectIds.length > 0 && teacherIds.length > 0
      ? await getDb()
          .select({
            teacherId: teacherSubjects.teacherId,
            subjectId: teacherSubjects.subjectId,
          })
          .from(teacherSubjects)
          .where(
            and(
              inArray(teacherSubjects.teacherId, teacherIds),
              inArray(teacherSubjects.subjectId, subjectIds),
            ),
          )
      : [];

  const periodsByDay = new Map<number, number[]>();
  for (const slot of slotRows) {
    if (slot.periodNumber === null) continue;
    const list = periodsByDay.get(slot.dayOfWeek) ?? [];
    list.push(slot.periodNumber);
    periodsByDay.set(slot.dayOfWeek, list);
  }

  const activeDays = dayRows
    .filter((row) => row.isActive)
    .map((row) => ({
      dayOfWeek: row.dayOfWeek,
      label: DAY_NAMES[row.dayOfWeek - 1],
      lessonPeriods: (periodsByDay.get(row.dayOfWeek) ?? []).sort(
        (a, b) => a - b,
      ),
    }));

  return {
    semester,
    activeDays,
    classes: classRows.map((row) => ({
      id: row.id,
      label: classLabel(row),
      gradeLevel: row.gradeLevel,
      section: row.section,
      departmentCode: row.departmentCode,
    })),
    classSubjectRows: normalizedClassSubjects,
    assignmentRows: normalizedAssignments,
    existingSchedules: scheduleRows,
    mappedTeacherSubjects: new Set(
      mappingRows.map((row) => `${row.teacherId}:${row.subjectId}`),
    ),
  };
}

function buildReadiness(data: GenerationData): GenerationReadiness {
  const capacity = data.activeDays.reduce(
    (total, day) => total + day.lessonPeriods.length,
    0,
  );
  const classRequired = new Map<string, number>();
  for (const row of data.classSubjectRows) {
    classRequired.set(
      row.classId,
      (classRequired.get(row.classId) ?? 0) + row.weeklyPeriods,
    );
  }
  const teacherRequired = new Map<string, { name: string; required: number }>();
  for (const row of data.assignmentRows) {
    const current = teacherRequired.get(row.teacherId);
    if (current) current.required += row.weeklyPeriods;
    else
      teacherRequired.set(row.teacherId, {
        name: row.teacherName,
        required: row.weeklyPeriods,
      });
  }

  const warnings: ReadinessWarning[] = [];
  if (data.classSubjectRows.length === 0) {
    warnings.push({
      level: "error",
      message: "Belum ada JP mapel per kelas. Atur di menu Kurikulum Kelas.",
    });
  }
  if (data.assignmentRows.length === 0) {
    warnings.push({
      level: "error",
      message:
        "Belum ada pembagian JP ke guru. Atur di menu Kurikulum Kelas.",
    });
  }
  if (data.activeDays.length === 0) {
    warnings.push({
      level: "error",
      message: "Belum ada hari aktif pada semester ini.",
    });
  }

  const hasCapacity = capacity > 0;
  if (data.activeDays.length > 0 && !hasCapacity) {
    warnings.push({
      level: "error",
      code: "NO_CAPACITY",
      message:
        "Belum ada jam pelajaran (LESSON) pada hari aktif. Atur atau salin susunan jam di menu Jam Pelajaran sebelum membuat jadwal.",
    });
  }

  if (hasCapacity) {
    const daysWithoutLesson = data.activeDays.filter(
      (day) => day.lessonPeriods.length === 0,
    );
    if (daysWithoutLesson.length > 0) {
      warnings.push({
        level: "warning",
        code: "DAY_NO_LESSON",
        message: `Hari ${daysWithoutLesson
          .map((day) => day.label)
          .join(", ")} belum memiliki jam pelajaran.`,
      });
    }
  }

  const classDemand = data.classes.map((row) => {
    const required = classRequired.get(row.id) ?? 0;
    const ok = required <= capacity;
    if (!ok && hasCapacity) {
      warnings.push({
        level: "warning",
        message: `Kebutuhan JP ${row.label} (${required}) melebihi kapasitas minggu (${capacity}).`,
      });
    }
    return { classId: row.id, label: row.label, required, capacity, ok };
  });

  const teacherDemand = [...teacherRequired.entries()].map(
    ([teacherId, value]) => {
      const ok = value.required <= capacity;
      if (!ok && hasCapacity) {
        warnings.push({
          level: "warning",
          message: `Beban guru ${value.name} (${value.required} JP) melebihi kapasitas minggu (${capacity}).`,
        });
      }
      return {
        teacherId,
        name: value.name,
        required: value.required,
        capacity,
        ok,
      };
    },
  );

  for (const row of data.assignmentRows) {
    if (!data.mappedTeacherSubjects.has(`${row.teacherId}:${row.subjectId}`)) {
      warnings.push({
        level: "warning",
        message: `Guru ${row.teacherName} belum dipetakan ke mapel ${row.subjectName}.`,
      });
    }
  }

  const assignmentTotalByClassSubject = new Map<string, number>();
  for (const row of data.assignmentRows) {
    assignmentTotalByClassSubject.set(
      row.classSubjectId,
      (assignmentTotalByClassSubject.get(row.classSubjectId) ?? 0) +
        row.weeklyPeriods,
    );
  }
  for (const row of data.classSubjectRows) {
    const assigned = assignmentTotalByClassSubject.get(row.id) ?? 0;
    if (assigned !== row.weeklyPeriods) {
      warnings.push({
        level: "warning",
        message: `${row.classLabel} · ${row.subjectName}: total JP guru (${assigned}) belum sama dengan JP mapel (${row.weeklyPeriods}).`,
      });
    }
  }

  return {
    semester: data.semester,
    activeDays: data.activeDays,
    totalCapacity: capacity,
    classes: data.classes.map((row) => ({ id: row.id, label: row.label })),
    classDemand,
    teacherDemand,
    classSubjectCount: data.classSubjectRows.length,
    assignmentCount: data.assignmentRows.length,
    warnings,
    ready: !warnings.some((warning) => warning.level === "error"),
  };
}

export async function getGenerationReadiness(semesterId: string) {
  const data = await loadGenerationData(semesterId);
  return buildReadiness(data);
}

function countExistingByAssignment(data: GenerationData) {
  const counts = new Map<string, number>();
  for (const row of data.existingSchedules) {
    const key = `${row.classId}:${row.subjectId}:${row.teacherId}`;
    counts.set(
      key,
      (counts.get(key) ?? 0) + (row.periodEnd - row.periodStart + 1),
    );
  }
  return counts;
}

export async function createScheduleRun(
  input: GenerateScheduleInput,
  actorId: string,
) {
  const data = await loadGenerationData(input.semesterId);
  const readiness = buildReadiness(data);
  if (data.activeDays.every((day) => day.lessonPeriods.length === 0)) {
    throw new ValidationError(
      "Belum ada hari aktif dengan jam pelajaran. Atur hari aktif dan jam terlebih dahulu.",
    );
  }
  if (data.assignmentRows.length === 0) {
    throw new ValidationError(
      "Belum ada pembagian JP ke guru. Atur kurikulum kelas terlebih dahulu.",
    );
  }

  const existingCounts = countExistingByAssignment(data);
  const validAssignments: GeneratorAssignment[] = [];
  const invalidAssignments: GeneratorAssignment[] = [];
  for (const row of data.assignmentRows) {
    const assignment: GeneratorAssignment = {
      id: row.id,
      classId: row.classId,
      classLabel: row.classLabel,
      subjectId: row.subjectId,
      subjectName: row.subjectName,
      teacherId: row.teacherId,
      teacherName: row.teacherName,
      weeklyPeriods: row.weeklyPeriods,
      existingPeriods:
        existingCounts.get(
          `${row.classId}:${row.subjectId}:${row.teacherId}`,
        ) ?? 0,
    };
    if (data.mappedTeacherSubjects.has(`${row.teacherId}:${row.subjectId}`)) {
      validAssignments.push(assignment);
    } else {
      invalidAssignments.push(assignment);
    }
  }

  const days: GeneratorDay[] = data.activeDays
    .filter((day) => day.lessonPeriods.length > 0)
    .map((day) => ({ dayOfWeek: day.dayOfWeek, periods: day.lessonPeriods }));

  const busy: GeneratorBusy[] = [];
  for (const row of data.existingSchedules) {
    for (let period = row.periodStart; period <= row.periodEnd; period += 1) {
      busy.push({
        teacherId: row.teacherId,
        classId: row.classId,
        dayOfWeek: row.dayOfWeek,
        period,
      });
    }
  }

  const result = generateSchedule({
    assignments: validAssignments,
    days,
    busy,
    maxConsecutive: input.maxConsecutive,
    restarts: input.restarts,
  });

  for (const assignment of invalidAssignments) {
    const demand = Math.max(
      0,
      assignment.weeklyPeriods - assignment.existingPeriods,
    );
    if (demand === 0) continue;
    result.unscheduled.push({
      assignmentId: assignment.id,
      classId: assignment.classId,
      classLabel: assignment.classLabel,
      subjectId: assignment.subjectId,
      subjectName: assignment.subjectName,
      teacherId: assignment.teacherId,
      teacherName: assignment.teacherName,
      reason: "Guru belum dipetakan ke mapel ini.",
    });
    result.stats.requiredPeriods += demand;
    result.stats.unscheduledPeriods += demand;
  }

  const classById = new Map(data.classes.map((row) => [row.id, row.label]));
  const subjectById = new Map(
    data.classSubjectRows.map((row) => [row.subjectId, row.subjectName]),
  );
  const teacherById = new Map(
    data.assignmentRows.map((row) => [row.teacherId, row.teacherName]),
  );

  const rows: ScheduleRunRow[] = result.schedules.map((row) => ({
    classId: row.classId,
    classLabel: classById.get(row.classId) ?? "",
    subjectId: row.subjectId,
    subjectName: subjectById.get(row.subjectId) ?? "",
    teacherId: row.teacherId,
    teacherName: teacherById.get(row.teacherId) ?? "",
    dayOfWeek: row.dayOfWeek,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
  }));

  const payload: ScheduleRunPayload = {
    options: {
      maxConsecutive: input.maxConsecutive,
      restarts: input.restarts,
    },
    rows,
    unscheduled: result.unscheduled,
    stats: result.stats,
    generatedAt: new Date().toISOString(),
  };
  const summary: ScheduleRunSummary = result.stats;

  const [run] = await getDb()
    .insert(scheduleRuns)
    .values({
      semesterId: input.semesterId,
      status: "DRAFT",
      createdBy: actorId,
      payload,
      summary,
    })
    .returning();

  return {
    run,
    readiness,
    payload,
  };
}

export async function listScheduleRuns(semesterId: string) {
  return getDb()
    .select({
      id: scheduleRuns.id,
      semesterId: scheduleRuns.semesterId,
      status: scheduleRuns.status,
      summary: scheduleRuns.summary,
      createdAt: scheduleRuns.createdAt,
      committedAt: scheduleRuns.committedAt,
      cancelledAt: scheduleRuns.cancelledAt,
      createdByName: users.name,
    })
    .from(scheduleRuns)
    .innerJoin(users, eq(scheduleRuns.createdBy, users.id))
    .where(eq(scheduleRuns.semesterId, semesterId))
    .orderBy(desc(scheduleRuns.createdAt));
}

export async function getScheduleRun(id: string) {
  const [row] = await getDb()
    .select({
      id: scheduleRuns.id,
      semesterId: scheduleRuns.semesterId,
      status: scheduleRuns.status,
      payload: scheduleRuns.payload,
      summary: scheduleRuns.summary,
      createdAt: scheduleRuns.createdAt,
      committedAt: scheduleRuns.committedAt,
      cancelledAt: scheduleRuns.cancelledAt,
      createdBy: scheduleRuns.createdBy,
      createdByName: users.name,
    })
    .from(scheduleRuns)
    .innerJoin(users, eq(scheduleRuns.createdBy, users.id))
    .where(eq(scheduleRuns.id, id))
    .limit(1);
  if (!row) return null;
  return {
    ...row,
    payload: row.payload as ScheduleRunPayload | null,
    summary: row.summary as ScheduleRunSummary | null,
  };
}

type BusyInterval = { start: number; end: number };
function hasConflict(
  map: Map<string, BusyInterval[]>,
  key: string,
  start: number,
  end: number,
) {
  return (map.get(key) ?? []).some(
    (interval) => interval.start <= end && interval.end >= start,
  );
}
function addInterval(
  map: Map<string, BusyInterval[]>,
  key: string,
  start: number,
  end: number,
) {
  const list = map.get(key) ?? [];
  list.push({ start, end });
  map.set(key, list);
}

export async function commitScheduleRun(runId: string, actorId: string) {
  const db = getDbPool();
  return db.transaction(async (tx) => {
    const [run] = await tx
      .select()
      .from(scheduleRuns)
      .where(eq(scheduleRuns.id, runId))
      .for("update")
      .limit(1);
    if (!run) throw new NotFoundError("Draft generator tidak ditemukan.");
    if (run.status !== "DRAFT") {
      throw new ConflictError(
        "Draft generator ini sudah diproses dan tidak dapat di-commit ulang.",
      );
    }

    const payload = run.payload as ScheduleRunPayload | null;
    if (!payload || !Array.isArray(payload.rows)) {
      throw new ValidationError("Draft generator tidak memiliki data jadwal.");
    }

    const dayRows = await tx
      .select({
        dayOfWeek: semesterDays.dayOfWeek,
        isActive: semesterDays.isActive,
      })
      .from(semesterDays)
      .where(eq(semesterDays.semesterId, run.semesterId));
    const activeDays = new Set(
      dayRows.filter((row) => row.isActive).map((row) => row.dayOfWeek),
    );

    const slotRows = await tx
      .select({
        dayOfWeek: timeSlots.dayOfWeek,
        periodNumber: timeSlots.periodNumber,
      })
      .from(timeSlots)
      .where(
        and(
          eq(timeSlots.semesterId, run.semesterId),
          eq(timeSlots.kind, "LESSON"),
        ),
      );
    const periodsByDay = new Map<number, Set<number>>();
    for (const row of slotRows) {
      if (row.periodNumber === null) continue;
      const set = periodsByDay.get(row.dayOfWeek) ?? new Set<number>();
      set.add(row.periodNumber);
      periodsByDay.set(row.dayOfWeek, set);
    }

    const existingRows = await tx
      .select({
        classId: schedules.classId,
        teacherId: schedules.teacherId,
        dayOfWeek: schedules.dayOfWeek,
        periodStart: schedules.periodStart,
        periodEnd: schedules.periodEnd,
      })
      .from(schedules)
      .where(
        and(
          eq(schedules.semesterId, run.semesterId),
          eq(schedules.isActive, true),
          isNull(schedules.deletedAt),
        ),
      );
    const teacherBusy = new Map<string, BusyInterval[]>();
    const classBusy = new Map<string, BusyInterval[]>();
    for (const row of existingRows) {
      addInterval(
        teacherBusy,
        `${row.teacherId}:${row.dayOfWeek}`,
        row.periodStart,
        row.periodEnd,
      );
      addInterval(
        classBusy,
        `${row.classId}:${row.dayOfWeek}`,
        row.periodStart,
        row.periodEnd,
      );
    }

    const teacherIds = [...new Set(payload.rows.map((row) => row.teacherId))];
    const subjectIds = [...new Set(payload.rows.map((row) => row.subjectId))];
    const mappings =
      teacherIds.length > 0 && subjectIds.length > 0
        ? await tx
            .select({
              teacherId: teacherSubjects.teacherId,
              subjectId: teacherSubjects.subjectId,
            })
            .from(teacherSubjects)
            .where(
              and(
                inArray(teacherSubjects.teacherId, teacherIds),
                inArray(teacherSubjects.subjectId, subjectIds),
              ),
            )
        : [];
    const mappingKeys = new Set(
      mappings.map((row) => `${row.teacherId}:${row.subjectId}`),
    );

    const toInsert: (typeof schedules.$inferInsert)[] = [];
    const skipped: { reason: string; row: ScheduleRunRow }[] = [];

    for (const row of payload.rows) {
      if (!activeDays.has(row.dayOfWeek)) {
        skipped.push({ reason: "Hari tidak aktif.", row });
        continue;
      }
      const dayPeriods = periodsByDay.get(row.dayOfWeek);
      if (
        !dayPeriods ||
        !dayPeriods.has(row.periodStart) ||
        !dayPeriods.has(row.periodEnd)
      ) {
        skipped.push({
          reason: "Nomor jam tidak tersedia pada hari tersebut.",
          row,
        });
        continue;
      }
      if (!mappingKeys.has(`${row.teacherId}:${row.subjectId}`)) {
        skipped.push({ reason: "Guru belum dipetakan ke mapel.", row });
        continue;
      }
      if (
        hasConflict(
          teacherBusy,
          `${row.teacherId}:${row.dayOfWeek}`,
          row.periodStart,
          row.periodEnd,
        )
      ) {
        skipped.push({ reason: "Guru bentrok dengan jadwal lain.", row });
        continue;
      }
      if (
        hasConflict(
          classBusy,
          `${row.classId}:${row.dayOfWeek}`,
          row.periodStart,
          row.periodEnd,
        )
      ) {
        skipped.push({ reason: "Kelas bentrok dengan jadwal lain.", row });
        continue;
      }

      toInsert.push({
        semesterId: run.semesterId,
        teacherId: row.teacherId,
        subjectId: row.subjectId,
        classId: row.classId,
        dayOfWeek: row.dayOfWeek,
        periodStart: row.periodStart,
        periodEnd: row.periodEnd,
      });
      addInterval(
        teacherBusy,
        `${row.teacherId}:${row.dayOfWeek}`,
        row.periodStart,
        row.periodEnd,
      );
      addInterval(
        classBusy,
        `${row.classId}:${row.dayOfWeek}`,
        row.periodStart,
        row.periodEnd,
      );
    }

    if (toInsert.length > 0) {
      await tx.insert(schedules).values(toInsert);
    }

    const summary: ScheduleRunSummary = {
      ...(payload.stats ?? {}),
      committed: toInsert.length,
      skipped: skipped.length,
      skippedRows: skipped.slice(0, 50),
    };
    await tx
      .update(scheduleRuns)
      .set({
        status: "COMMITTED",
        committedAt: new Date(),
        summary,
        updatedAt: new Date(),
      })
      .where(eq(scheduleRuns.id, runId));

    await writeAudit(tx, {
      actorId,
      action: "schedule.run.commit",
      entityType: "schedule_run",
      entityId: runId,
      payload: {
        semesterId: run.semesterId,
        committed: toInsert.length,
        skipped: skipped.length,
      },
    });

    return { committed: toInsert.length, skipped };
  });
}

export async function cancelScheduleRun(runId: string, actorId: string) {
  const db = getDbPool();
  await db.transaction(async (tx) => {
    const [run] = await tx
      .select()
      .from(scheduleRuns)
      .where(eq(scheduleRuns.id, runId))
      .for("update")
      .limit(1);
    if (!run) throw new NotFoundError("Draft generator tidak ditemukan.");
    if (run.status !== "DRAFT") {
      throw new ConflictError("Hanya draft yang dapat dibatalkan.");
    }
    await tx
      .update(scheduleRuns)
      .set({
        status: "CANCELLED",
        cancelledAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(scheduleRuns.id, runId));
    await writeAudit(tx, {
      actorId,
      action: "schedule.run.cancel",
      entityType: "schedule_run",
      entityId: runId,
      payload: { semesterId: run.semesterId },
    });
  });
}
