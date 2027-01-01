import "server-only";

import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import {
  academicYears,
  classes,
  classSubjects,
  departments,
  journals,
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
import { listSessionPatternsByWeeklyPeriods } from "@/data-access/session-patterns";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import type { ScheduleBatchInput } from "@/lib/validators/schedule";
import { classLabel } from "@/lib/utils";

export type ScheduleEditorTarget = {
  id: string;
  classId: string;
  subjectId: string;
  teacherId: string;
  weeklyPeriods: number;
  patterns: number[][];
  source: "override" | "global" | "flexible";
};

export type ScheduleEditorMeta = {
  semester: {
    id: string;
    name: string;
    academicYearId: string;
    academicYearName: string;
  };
  targets: ScheduleEditorTarget[];
  classTargetJp: Record<string, number>;
  teacherSubjectKeys: string[];
};

export async function getScheduleEditorMeta(
  semesterId: string,
): Promise<ScheduleEditorMeta> {
  const [semester] = await getDb()
    .select({
      id: semesters.id,
      name: semesters.name,
      academicYearId: semesters.academicYearId,
      academicYearName: academicYears.name,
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

  const [patternsByWeekly, subjectRows, mappingRows] = await Promise.all([
    listSessionPatternsByWeeklyPeriods(),
    getDb()
      .select({
        id: classSubjects.id,
        classId: classSubjects.classId,
        subjectId: classSubjects.subjectId,
        weeklyPeriods: classSubjects.weeklyPeriods,
      })
      .from(classSubjects)
      .innerJoin(classes, eq(classSubjects.classId, classes.id))
      .innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
      .where(
        and(
          eq(classes.academicYearId, semester.academicYearId),
          eq(classSubjects.isActive, true),
          eq(classes.isActive, true),
          isNull(classes.deletedAt),
          eq(subjects.isActive, true),
          isNull(subjects.deletedAt),
        ),
      )
      .orderBy(asc(classes.gradeLevel), asc(classes.section)),
    getDb()
      .select({
        teacherId: teacherSubjects.teacherId,
        subjectId: teacherSubjects.subjectId,
      })
      .from(teacherSubjects),
  ]);

  const classTargetJp: Record<string, number> = {};
  for (const row of subjectRows) {
    classTargetJp[row.classId] =
      (classTargetJp[row.classId] ?? 0) + row.weeklyPeriods;
  }

  const subjectById = new Map(subjectRows.map((row) => [row.id, row]));
  const assignmentRows =
    subjectRows.length > 0
      ? await getDb()
          .select({
            id: teachingAssignments.id,
            classSubjectId: teachingAssignments.classSubjectId,
            teacherId: teachingAssignments.teacherId,
            weeklyPeriods: teachingAssignments.weeklyPeriods,
            sessionSizes: teachingAssignments.sessionSizes,
          })
          .from(teachingAssignments)
          .where(
            inArray(
              teachingAssignments.classSubjectId,
              subjectRows.map((row) => row.id),
            ),
          )
          .orderBy(asc(teachingAssignments.teacherId))
      : [];

  const targets: ScheduleEditorTarget[] = assignmentRows
    .map((row) => {
      const classSubject = subjectById.get(row.classSubjectId);
      if (!classSubject) return null;
      const override =
        row.sessionSizes && row.sessionSizes.length > 0
          ? [row.sessionSizes.map(Number)]
          : null;
      const patterns =
        override ?? patternsByWeekly.get(row.weeklyPeriods) ?? [];
      return {
        id: row.id,
        classId: classSubject.classId,
        subjectId: classSubject.subjectId,
        teacherId: row.teacherId,
        weeklyPeriods: row.weeklyPeriods,
        patterns,
        source: override ? "override" : patterns.length > 0 ? "global" : "flexible",
      } satisfies ScheduleEditorTarget;
    })
    .filter((row): row is ScheduleEditorTarget => row !== null);

  return {
    semester,
    targets,
    classTargetJp,
    teacherSubjectKeys: mappingRows.map(
      (row) => `${row.teacherId}:${row.subjectId}`,
    ),
  };
}

type BatchScheduleRow = {
  tempId?: string;
  id?: string;
  teacherId: string;
  subjectId: string;
  classId: string;
  dayOfWeek: number;
  periodStart: number;
  periodEnd: number;
  room?: string | null;
};

function roomValue(value: string | null | undefined) {
  return value && value.trim().length > 0 ? value : null;
}

export async function saveScheduleBatch(
  input: ScheduleBatchInput,
  actorId: string,
) {
  const db = getDbPool();
  return db.transaction(async (tx) => {
    const [semester] = await tx
      .select({
        id: semesters.id,
        academicYearId: semesters.academicYearId,
      })
      .from(semesters)
      .innerJoin(academicYears, eq(semesters.academicYearId, academicYears.id))
      .where(
        and(
          eq(semesters.id, input.semesterId),
          isNull(semesters.deletedAt),
          isNull(academicYears.deletedAt),
        ),
      )
      .limit(1);
    if (!semester) throw new NotFoundError("Semester tidak ditemukan.");

    const classRows = await tx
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
      );
    const subjectRows = await tx
      .select({ id: subjects.id, name: subjects.name })
      .from(subjects)
      .where(and(eq(subjects.isActive, true), isNull(subjects.deletedAt)));
    const teacherRows = await tx
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(and(eq(users.isActive, true), isNull(users.deletedAt)));
    const mappingRows = await tx
      .select({
        teacherId: teacherSubjects.teacherId,
        subjectId: teacherSubjects.subjectId,
      })
      .from(teacherSubjects);
    const dayRows = await tx
      .select({
        dayOfWeek: semesterDays.dayOfWeek,
        isActive: semesterDays.isActive,
      })
      .from(semesterDays)
      .where(eq(semesterDays.semesterId, input.semesterId));
    const slotRows = await tx
      .select({
        dayOfWeek: timeSlots.dayOfWeek,
        periodNumber: timeSlots.periodNumber,
      })
      .from(timeSlots)
      .where(
        and(
          eq(timeSlots.semesterId, input.semesterId),
          eq(timeSlots.kind, "LESSON"),
        ),
      );
    const existingRows = await tx
      .select({
        id: schedules.id,
        teacherId: schedules.teacherId,
        subjectId: schedules.subjectId,
        classId: schedules.classId,
        dayOfWeek: schedules.dayOfWeek,
        periodStart: schedules.periodStart,
        periodEnd: schedules.periodEnd,
        room: schedules.room,
      })
      .from(schedules)
      .where(
        and(
          eq(schedules.semesterId, input.semesterId),
          eq(schedules.isActive, true),
          isNull(schedules.deletedAt),
        ),
      )
      .for("update");

    const classMap = new Map(
      classRows.map((row) => [row.id, classLabel(row)]),
    );
    const subjectMap = new Map(subjectRows.map((row) => [row.id, row.name]));
    const teacherMap = new Map(teacherRows.map((row) => [row.id, row.name]));
    const mappingSet = new Set(
      mappingRows.map((row) => `${row.teacherId}:${row.subjectId}`),
    );
    const dayMap = new Map(dayRows.map((row) => [row.dayOfWeek, row.isActive]));
    const lessonPeriods = new Map<number, Set<number>>();
    for (const row of slotRows) {
      if (row.periodNumber === null) continue;
      const set = lessonPeriods.get(row.dayOfWeek) ?? new Set<number>();
      set.add(row.periodNumber);
      lessonPeriods.set(row.dayOfWeek, set);
    }

    const existingMap = new Map(existingRows.map((row) => [row.id, row]));
    const deleteIds = input.operations.delete.map((row) => row.id);
    const updateById = new Map(
      input.operations.update.map((row) => [row.id, row]),
    );
    for (const id of [...deleteIds, ...updateById.keys()]) {
      if (!existingMap.has(id)) {
        throw new NotFoundError(
          "Ada jadwal yang akan diubah atau dihapus tetapi sudah tidak ditemukan. Muat ulang halaman.",
        );
      }
    }
    if (deleteIds.length > 0) {
      const [journal] = await tx
        .select({ scheduleId: journals.scheduleId })
        .from(journals)
        .where(inArray(journals.scheduleId, deleteIds))
        .limit(1);
      if (journal) {
        throw new ConflictError(
          "Jadwal yang sudah memiliki jurnal tidak dapat dihapus.",
        );
      }
    }

    const finalRows: (BatchScheduleRow & { key: string })[] = [];
    for (const existing of existingRows) {
      if (deleteIds.includes(existing.id)) continue;
      const update = updateById.get(existing.id);
      finalRows.push({
        ...existing,
        ...(update
          ? {
              teacherId: update.teacherId,
              subjectId: update.subjectId,
              classId: update.classId,
              dayOfWeek: update.dayOfWeek,
              periodStart: update.periodStart,
              periodEnd: update.periodEnd,
              room: update.room,
            }
          : {}),
        key: existing.id,
      });
    }
    for (const create of input.operations.create) {
      finalRows.push({
        ...create,
        key: `new:${create.tempId}`,
      });
    }

    const teacherOwner = new Map<string, string>();
    const classOwner = new Map<string, string>();
    for (const row of finalRows) {
      if (row.periodStart > row.periodEnd) {
        throw new ValidationError("Jam selesai harus setelah jam mulai.");
      }
      const className = classMap.get(row.classId);
      if (!className) {
        throw new ValidationError(
          "Kelas tidak ditemukan atau tidak aktif pada tahun ajaran semester ini.",
        );
      }
      const subjectName = subjectMap.get(row.subjectId);
      if (!subjectName) {
        throw new ValidationError("Mapel tidak ditemukan atau tidak aktif.");
      }
      const teacherName = teacherMap.get(row.teacherId);
      if (!teacherName) {
        throw new ValidationError("Guru tidak ditemukan atau tidak aktif.");
      }
      if (!mappingSet.has(`${row.teacherId}:${row.subjectId}`)) {
        throw new ValidationError(
          `Guru ${teacherName} belum dipetakan ke mapel ${subjectName}.`,
        );
      }
      const dayLabel = DAY_NAMES[row.dayOfWeek - 1];
      if (dayMap.get(row.dayOfWeek) !== true) {
        throw new ValidationError(`Hari ${dayLabel} tidak aktif pada semester ini.`);
      }
      const available = lessonPeriods.get(row.dayOfWeek);
      if (!available || available.size === 0) {
        throw new ValidationError(
          `Hari ${dayLabel} belum memiliki susunan jam pelajaran.`,
        );
      }
      for (
        let period = row.periodStart;
        period <= row.periodEnd;
        period += 1
      ) {
        if (!available.has(period)) {
          throw new ValidationError(
            `Jam ${period} tidak tersedia pada hari ${dayLabel}.`,
          );
        }
        const teacherKey = `${row.teacherId}:${row.dayOfWeek}:${period}`;
        const teacherConflict = teacherOwner.get(teacherKey);
        if (teacherConflict && teacherConflict !== row.key) {
          const conflictRow = finalRows.find(
            (item) => item.key === teacherConflict,
          );
          const conflictSubject = conflictRow
            ? subjectMap.get(conflictRow.subjectId) ?? ""
            : "";
          throw new ConflictError(
            `Guru ${teacherName} bentrok pada hari ${dayLabel} jam ${period}${
              conflictSubject ? ` dengan ${conflictSubject}` : ""
            }.`,
          );
        }
        teacherOwner.set(teacherKey, row.key);

        const classKey = `${row.classId}:${row.dayOfWeek}:${period}`;
        const classConflict = classOwner.get(classKey);
        if (classConflict && classConflict !== row.key) {
          const conflictRow = finalRows.find(
            (item) => item.key === classConflict,
          );
          const conflictSubject = conflictRow
            ? subjectMap.get(conflictRow.subjectId) ?? ""
            : "";
          throw new ConflictError(
            `Kelas ${className} bentrok pada hari ${dayLabel} jam ${period}${
              conflictSubject ? ` dengan ${conflictSubject}` : ""
            }.`,
          );
        }
        classOwner.set(classKey, row.key);
      }
    }

    for (const id of deleteIds) {
      const before = existingMap.get(id)!;
      await tx
        .update(schedules)
        .set({ isActive: false, deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(schedules.id, id));
      await writeAudit(tx, {
        actorId,
        action: "schedule.delete",
        entityType: "schedule",
        entityId: id,
        payload: {
          semesterId: input.semesterId,
          ...before,
        },
      });
    }

    for (const update of input.operations.update) {
      const before = existingMap.get(update.id)!;
      const values = {
        teacherId: update.teacherId,
        subjectId: update.subjectId,
        classId: update.classId,
        dayOfWeek: update.dayOfWeek,
        periodStart: update.periodStart,
        periodEnd: update.periodEnd,
        room: roomValue(update.room),
      };
      await tx
        .update(schedules)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(schedules.id, update.id));
      await writeAudit(tx, {
        actorId,
        action: "schedule.update",
        entityType: "schedule",
        entityId: update.id,
        payload: {
          before: {
            teacherId: before.teacherId,
            subjectId: before.subjectId,
            classId: before.classId,
            dayOfWeek: before.dayOfWeek,
            periodStart: before.periodStart,
            periodEnd: before.periodEnd,
            room: before.room,
          },
          after: values,
        },
      });
    }

    const idMap: Record<string, string> = {};
    for (const create of input.operations.create) {
      const [row] = await tx
        .insert(schedules)
        .values({
          semesterId: input.semesterId,
          teacherId: create.teacherId,
          subjectId: create.subjectId,
          classId: create.classId,
          dayOfWeek: create.dayOfWeek,
          periodStart: create.periodStart,
          periodEnd: create.periodEnd,
          room: roomValue(create.room),
        })
        .returning({ id: schedules.id });
      idMap[create.tempId] = row.id;
      await writeAudit(tx, {
        actorId,
        action: "schedule.create",
        entityType: "schedule",
        entityId: row.id,
        payload: {
          semesterId: input.semesterId,
          teacherId: create.teacherId,
          subjectId: create.subjectId,
          classId: create.classId,
          dayOfWeek: create.dayOfWeek,
          periodStart: create.periodStart,
          periodEnd: create.periodEnd,
          room: roomValue(create.room),
        },
      });
    }

    return {
      created: input.operations.create.length,
      updated: input.operations.update.length,
      deleted: input.operations.delete.length,
      idMap,
    };
  });
}
