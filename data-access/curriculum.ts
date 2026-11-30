import "server-only";

import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  sum,
} from "drizzle-orm";

import {
  classes,
  classSubjects,
  departments,
  subjects,
  teacherSubjects,
  teachingAssignments,
  userRoles,
  users,
} from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";
import {
  ConflictError,
  isUniqueViolation,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import type {
  ClassSubjectInput,
  ClassSubjectsBulkInput,
  ClassSubjectUpdateInput,
} from "@/lib/validators/curriculum";

export type ClassSubjectRow = {
  id: string;
  classId: string;
  gradeLevel: number;
  section: string;
  departmentCode: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  weeklyPeriods: number;
  sessionPeriods: number | null;
  assignedPeriods: number;
  isActive: boolean;
  assignments: {
    id: string;
    teacherId: string;
    teacherName: string;
    weeklyPeriods: number;
  }[];
};

export async function listClassSubjectRows({
  academicYearId,
  classId,
}: {
  academicYearId: string;
  classId?: string;
}): Promise<ClassSubjectRow[]> {
  const rows = await getDb()
    .select({
      id: classSubjects.id,
      classId: classSubjects.classId,
      gradeLevel: classes.gradeLevel,
      section: classes.section,
      departmentCode: departments.code,
      subjectId: classSubjects.subjectId,
      subjectCode: subjects.code,
      subjectName: subjects.name,
      weeklyPeriods: classSubjects.weeklyPeriods,
      sessionPeriods: classSubjects.sessionPeriods,
      isActive: classSubjects.isActive,
    })
    .from(classSubjects)
    .innerJoin(classes, eq(classSubjects.classId, classes.id))
    .innerJoin(departments, eq(classes.departmentId, departments.id))
    .innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
    .where(
      and(
        eq(classes.academicYearId, academicYearId),
        classId ? eq(classSubjects.classId, classId) : undefined,
        isNull(classes.deletedAt),
        isNull(subjects.deletedAt),
      ),
    )
    .orderBy(
      asc(classes.gradeLevel),
      asc(classes.section),
      asc(subjects.name),
    );

  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const assignmentRows = await getDb()
    .select({
      id: teachingAssignments.id,
      classSubjectId: teachingAssignments.classSubjectId,
      teacherId: teachingAssignments.teacherId,
      teacherName: users.name,
      weeklyPeriods: teachingAssignments.weeklyPeriods,
    })
    .from(teachingAssignments)
    .innerJoin(users, eq(teachingAssignments.teacherId, users.id))
    .where(inArray(teachingAssignments.classSubjectId, ids))
    .orderBy(asc(users.name));

  const assignmentsBySubject = new Map<
    string,
    ClassSubjectRow["assignments"]
  >();
  for (const row of assignmentRows) {
    const list = assignmentsBySubject.get(row.classSubjectId) ?? [];
    list.push({
      id: row.id,
      teacherId: row.teacherId,
      teacherName: row.teacherName,
      weeklyPeriods: row.weeklyPeriods,
    });
    assignmentsBySubject.set(row.classSubjectId, list);
  }

  return rows.map((row) => {
    const assignments = assignmentsBySubject.get(row.id) ?? [];
    return {
      ...row,
      assignments,
      assignedPeriods: assignments.reduce(
        (total, item) => total + item.weeklyPeriods,
        0,
      ),
    };
  });
}

export async function listEligibleTeachers(subjectId: string) {
  return getDb()
    .selectDistinct({
      id: users.id,
      name: users.name,
    })
    .from(teacherSubjects)
    .innerJoin(users, eq(teacherSubjects.teacherId, users.id))
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .where(
      and(
        eq(teacherSubjects.subjectId, subjectId),
        eq(userRoles.role, "GURU"),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ),
    )
    .orderBy(asc(users.name));
}

export async function getClassSubjectDetail(id: string) {
  const [row] = await getDb()
    .select({
      id: classSubjects.id,
      classId: classSubjects.classId,
      subjectId: classSubjects.subjectId,
      subjectName: subjects.name,
      subjectCode: subjects.code,
      weeklyPeriods: classSubjects.weeklyPeriods,
      sessionPeriods: classSubjects.sessionPeriods,
      academicYearId: classes.academicYearId,
    })
    .from(classSubjects)
    .innerJoin(classes, eq(classSubjects.classId, classes.id))
    .innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
    .where(eq(classSubjects.id, id))
    .limit(1);
  return row ?? null;
}

export async function createClassSubject(
  input: ClassSubjectInput,
  actorId: string,
) {
  const [subject] = await getDb()
    .select({ id: subjects.id })
    .from(subjects)
    .where(
      and(
        eq(subjects.id, input.subjectId),
        eq(subjects.isActive, true),
        isNull(subjects.deletedAt),
      ),
    )
    .limit(1);
  if (!subject) throw new NotFoundError("Mapel tidak ditemukan.");

  const [classRow] = await getDb()
    .select({ id: classes.id })
    .from(classes)
    .where(
      and(
        eq(classes.id, input.classId),
        eq(classes.isActive, true),
        isNull(classes.deletedAt),
      ),
    )
    .limit(1);
  if (!classRow) throw new NotFoundError("Kelas tidak ditemukan.");

  try {
    const db = getDbPool();
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(classSubjects)
        .values({
          classId: input.classId,
          subjectId: input.subjectId,
          weeklyPeriods: input.weeklyPeriods,
          sessionPeriods: input.sessionPeriods,
        })
        .returning();
      await writeAudit(tx, {
        actorId,
        action: "class_subject.create",
        entityType: "class_subject",
        entityId: row.id,
        payload: input,
      });
      return row;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(
        "Mapel tersebut sudah ada untuk kelas ini. Ubah JP pada baris yang tersedia.",
      );
    }
    throw error;
  }
}

export async function createClassSubjects(
  input: ClassSubjectsBulkInput,
  actorId: string,
) {
  const [classRow] = await getDb()
    .select({ id: classes.id })
    .from(classes)
    .where(
      and(
        eq(classes.id, input.classId),
        eq(classes.isActive, true),
        isNull(classes.deletedAt),
      ),
    )
    .limit(1);
  if (!classRow) throw new NotFoundError("Kelas tidak ditemukan.");

  const deduped = new Map<
    string,
    { weeklyPeriods: number; sessionPeriods: number | null }
  >();
  for (const entry of input.entries) {
    deduped.set(entry.subjectId, {
      weeklyPeriods: entry.weeklyPeriods,
      sessionPeriods: entry.sessionPeriods,
    });
  }
  const entries = [...deduped.entries()].map(
    ([subjectId, value]) => ({
      subjectId,
      weeklyPeriods: value.weeklyPeriods,
      sessionPeriods: value.sessionPeriods,
    }),
  );
  if (entries.length === 0) {
    throw new ValidationError("Pilih minimal satu mapel.");
  }

  const subjectIds = entries.map((entry) => entry.subjectId);
  const subjectRows = await getDb()
    .select({ id: subjects.id })
    .from(subjects)
    .where(
      and(
        inArray(subjects.id, subjectIds),
        eq(subjects.isActive, true),
        isNull(subjects.deletedAt),
      ),
    );
  const validSubjects = new Set(subjectRows.map((row) => row.id));
  if (entries.some((entry) => !validSubjects.has(entry.subjectId))) {
    throw new ValidationError(
      "Ada mapel yang tidak ditemukan atau sedang tidak aktif.",
    );
  }

  const db = getDbPool();
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(classSubjects)
      .values(
        entries.map((entry) => ({
          classId: input.classId,
          subjectId: entry.subjectId,
          weeklyPeriods: entry.weeklyPeriods,
          sessionPeriods: entry.sessionPeriods,
        })),
      )
      .onConflictDoNothing()
      .returning();
    if (inserted.length > 0) {
      await writeAudit(tx, {
        actorId,
        action: "class_subject.create_bulk",
        entityType: "class_subject",
        entityId: input.classId,
        payload: {
          entries: inserted.map((row) => ({
            id: row.id,
            subjectId: row.subjectId,
            weeklyPeriods: row.weeklyPeriods,
            sessionPeriods: row.sessionPeriods,
          })),
        },
      });
    }
    return {
      created: inserted.length,
      skipped: entries.length - inserted.length,
    };
  });
}

export async function updateClassSubject(
  input: ClassSubjectUpdateInput,
  actorId: string,
) {
  const existing = await getClassSubjectDetail(input.classSubjectId);
  if (!existing) throw new NotFoundError("Mapel kelas tidak ditemukan.");

  const deduped = new Map<string, number>();
  for (const entry of input.assignments) {
    deduped.set(entry.teacherId, entry.weeklyPeriods);
  }
  const entries = [...deduped.entries()].map(([teacherId, weeklyPeriods]) => ({
    teacherId,
    weeklyPeriods,
  }));

  const [assigned] = await getDb()
    .select({ total: sum(teachingAssignments.weeklyPeriods) })
    .from(teachingAssignments)
    .where(eq(teachingAssignments.classSubjectId, input.classSubjectId));
  const existingAssignedTotal = Number(assigned?.total ?? 0);

  if (entries.length === 0) {
    if (existingAssignedTotal > 0) {
      throw new ValidationError(
        "Atur pembagian JP guru; total JP guru harus sama dengan JP mapel.",
      );
    }
  } else {
    const total = entries.reduce(
      (sumValue, entry) => sumValue + entry.weeklyPeriods,
      0,
    );
    if (total !== input.weeklyPeriods) {
      throw new ValidationError(
        `Total JP guru (${total}) harus sama dengan JP mapel (${input.weeklyPeriods}).`,
      );
    }

    const teacherIds = entries.map((entry) => entry.teacherId);
    const mappings = await getDb()
      .select({ teacherId: teacherSubjects.teacherId })
      .from(teacherSubjects)
      .innerJoin(users, eq(teacherSubjects.teacherId, users.id))
      .where(
        and(
          inArray(teacherSubjects.teacherId, teacherIds),
          eq(teacherSubjects.subjectId, existing.subjectId),
          eq(users.isActive, true),
          isNull(users.deletedAt),
        ),
      );
    const mapped = new Set(mappings.map((row) => row.teacherId));
    const unmapped = teacherIds.filter((id) => !mapped.has(id));
    if (unmapped.length > 0) {
      throw new ValidationError(
        "Ada guru yang belum dipetakan ke mapel ini. Atur di menu Mapping Guru–Mapel.",
      );
    }
  }

  const db = getDbPool();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(classSubjects)
      .set({
        weeklyPeriods: input.weeklyPeriods,
        sessionPeriods: input.sessionPeriods,
        updatedAt: new Date(),
      })
      .where(eq(classSubjects.id, input.classSubjectId))
      .returning();

    if (entries.length > 0) {
      await tx
        .delete(teachingAssignments)
        .where(
          eq(teachingAssignments.classSubjectId, input.classSubjectId),
        );
      await tx.insert(teachingAssignments).values(
        entries.map((entry) => ({
          classSubjectId: input.classSubjectId,
          teacherId: entry.teacherId,
          weeklyPeriods: entry.weeklyPeriods,
        })),
      );
    }

    await writeAudit(tx, {
      actorId,
      action: "class_subject.update",
      entityType: "class_subject",
      entityId: input.classSubjectId,
      payload: {
        before: {
          weeklyPeriods: existing.weeklyPeriods,
          sessionPeriods: existing.sessionPeriods,
          assignedPeriods: existingAssignedTotal,
        },
        after: {
          weeklyPeriods: input.weeklyPeriods,
          sessionPeriods: input.sessionPeriods,
          assignments: entries,
        },
      },
    });
    return row;
  });
}

export async function deleteClassSubject(id: string, actorId: string) {
  const existing = await getClassSubjectDetail(id);
  if (!existing) throw new NotFoundError("Mapel kelas tidak ditemukan.");

  const db = getDbPool();
  await db.transaction(async (tx) => {
    await tx.delete(classSubjects).where(eq(classSubjects.id, id));
    await writeAudit(tx, {
      actorId,
      action: "class_subject.delete",
      entityType: "class_subject",
      entityId: id,
      payload: {
        classId: existing.classId,
        subjectId: existing.subjectId,
        weeklyPeriods: existing.weeklyPeriods,
      },
    });
  });
}

export type ClassSubjectImportEntry = {
  classId: string;
  subjectId: string;
  weeklyPeriods: number;
  sessionPeriods: number | null;
};

export type ClassSubjectImportResult = {
  created: number;
  updated: number;
  unchanged: number;
  totalEntries: number;
  classCount: number;
};

export async function importClassSubjects(
  input: {
    academicYearId: string;
    entries: ClassSubjectImportEntry[];
  },
  actorId: string,
): Promise<ClassSubjectImportResult> {
  const merged = new Map<
    string,
    {
      classId: string;
      subjectId: string;
      weeklyPeriods: number;
      sessionPeriods: number | null;
    }
  >();
  for (const entry of input.entries) {
    const key = `${entry.classId}|${entry.subjectId}`;
    const current = merged.get(key);
    if (current) {
      current.weeklyPeriods += entry.weeklyPeriods;
      if (entry.sessionPeriods !== null) {
        current.sessionPeriods = entry.sessionPeriods;
      }
    } else {
      merged.set(key, { ...entry });
    }
  }
  const entries = [...merged.values()];
  if (entries.length === 0) {
    throw new ValidationError("Tidak ada baris kurikulum untuk diimpor.");
  }
  if (entries.some((entry) => entry.weeklyPeriods > 40)) {
    throw new ValidationError(
      "Total JP hasil penggabungan baris melebihi 40 JP per mapel.",
    );
  }

  const classIds = [...new Set(entries.map((entry) => entry.classId))];
  const subjectIds = [...new Set(entries.map((entry) => entry.subjectId))];

  const db = getDbPool();
  return db.transaction(async (tx) => {
    const validClasses = await tx
      .select({ id: classes.id })
      .from(classes)
      .where(
        and(
          inArray(classes.id, classIds),
          eq(classes.academicYearId, input.academicYearId),
          eq(classes.isActive, true),
          isNull(classes.deletedAt),
        ),
      );
    if (validClasses.length !== classIds.length) {
      throw new ValidationError(
        "Ada kelas yang tidak ditemukan atau bukan bagian dari tahun ajaran ini.",
      );
    }

    const validSubjects = await tx
      .select({ id: subjects.id })
      .from(subjects)
      .where(
        and(
          inArray(subjects.id, subjectIds),
          eq(subjects.isActive, true),
          isNull(subjects.deletedAt),
        ),
      );
    if (validSubjects.length !== subjectIds.length) {
      throw new ValidationError(
        "Ada mapel yang tidak ditemukan atau sedang tidak aktif.",
      );
    }

    const existingRows = await tx
      .select({
        id: classSubjects.id,
        classId: classSubjects.classId,
        subjectId: classSubjects.subjectId,
        weeklyPeriods: classSubjects.weeklyPeriods,
        sessionPeriods: classSubjects.sessionPeriods,
      })
      .from(classSubjects)
      .where(
        and(
          inArray(classSubjects.classId, classIds),
          inArray(classSubjects.subjectId, subjectIds),
        ),
      );
    const existingByKey = new Map(
      existingRows.map((row) => [`${row.classId}|${row.subjectId}`, row]),
    );

    const existingIds = existingRows.map((row) => row.id);
    const assignedRows =
      existingIds.length > 0
        ? await tx
            .select({
              classSubjectId: teachingAssignments.classSubjectId,
              total: sum(teachingAssignments.weeklyPeriods),
            })
            .from(teachingAssignments)
            .where(inArray(teachingAssignments.classSubjectId, existingIds))
            .groupBy(teachingAssignments.classSubjectId)
        : [];
    const assignedByClassSubject = new Map(
      assignedRows.map((row) => [
        row.classSubjectId,
        Number(row.total ?? 0),
      ]),
    );

    let created = 0;
    let updated = 0;
    let unchanged = 0;

    for (const entry of entries) {
      const existing = existingByKey.get(
        `${entry.classId}|${entry.subjectId}`,
      );
      if (!existing) {
        await tx.insert(classSubjects).values({
          classId: entry.classId,
          subjectId: entry.subjectId,
          weeklyPeriods: entry.weeklyPeriods,
          sessionPeriods: entry.sessionPeriods,
        });
        created += 1;
        continue;
      }

      const assigned = assignedByClassSubject.get(existing.id) ?? 0;
      if (entry.weeklyPeriods < assigned) {
        throw new ValidationError(
          `JP mapel tidak boleh lebih kecil dari total JP guru (${assigned}). Periksa pembagian guru sebelum import.`,
        );
      }
      if (
        entry.weeklyPeriods === existing.weeklyPeriods &&
        entry.sessionPeriods === existing.sessionPeriods
      ) {
        unchanged += 1;
        continue;
      }

      await tx
        .update(classSubjects)
        .set({
          weeklyPeriods: entry.weeklyPeriods,
          sessionPeriods: entry.sessionPeriods,
          updatedAt: new Date(),
        })
        .where(eq(classSubjects.id, existing.id));
      updated += 1;
    }

    await writeAudit(tx, {
      actorId,
      action: "class_subject.import",
      entityType: "class_subject",
      payload: {
        academicYearId: input.academicYearId,
        created,
        updated,
        unchanged,
        totalEntries: entries.length,
        classCount: classIds.length,
      },
    });

    return {
      created,
      updated,
      unchanged,
      totalEntries: entries.length,
      classCount: classIds.length,
    };
  });
}

