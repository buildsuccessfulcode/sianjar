import "./load-env";

import { and, asc, eq, inArray, isNull, sum } from "drizzle-orm";

import {
  academicYears,
  classes,
  classSubjects,
  departments,
  subjects,
  teachingAssignments,
  userRoles,
  users,
} from "@/db/schema";
import {
  KURIKULUM_2026_2027,
  KURIKULUM_TARGET_YEAR,
} from "@/db/seed-data/kurikulum-2026-2027";
import { writeAudit } from "@/lib/audit";
import { getDbPool } from "@/lib/db";

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

async function main() {
  const db = getDbPool();

  try {
    const [year] = await db
      .select()
      .from(academicYears)
      .where(
        and(
          eq(academicYears.isActive, true),
          isNull(academicYears.deletedAt),
        ),
      )
      .limit(1);
    if (!year) throw new Error("Tidak ada tahun ajaran aktif.");
    if (year.name !== KURIKULUM_TARGET_YEAR) {
      throw new Error(
        `Tahun ajaran aktif ${year.name}, bukan ${KURIKULUM_TARGET_YEAR}.`,
      );
    }

    const [admin] = await db
      .select({ id: users.id })
      .from(users)
      .innerJoin(userRoles, eq(userRoles.userId, users.id))
      .where(
        and(
          eq(userRoles.role, "ADMIN"),
          eq(users.isActive, true),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);
    const [waka] = admin
      ? [undefined]
      : await db
          .select({ id: users.id })
          .from(users)
          .innerJoin(userRoles, eq(userRoles.userId, users.id))
          .where(
            and(
              eq(userRoles.role, "WAKA_KURIKULUM"),
              eq(users.isActive, true),
              isNull(users.deletedAt),
            ),
          )
          .limit(1);
    const actorId = admin?.id ?? waka?.id;
    if (!actorId) throw new Error("Tidak ada user Admin/Waka Kurikulum aktif.");

    const classRows = await db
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
          eq(classes.academicYearId, year.id),
          eq(classes.isActive, true),
          isNull(classes.deletedAt),
        ),
      )
      .orderBy(asc(classes.gradeLevel), asc(departments.code));
    const classByLabel = new Map(
      classRows.map((row) => [
        normalize(
          [row.gradeLevel, row.departmentCode, row.section]
            .filter(Boolean)
            .join(" "),
        ),
        row,
      ]),
    );

    const subjectRows = await db
      .select({ id: subjects.id, code: subjects.code })
      .from(subjects)
      .where(and(eq(subjects.isActive, true), isNull(subjects.deletedAt)));
    const subjectByCode = new Map(
      subjectRows.map((row) => [row.code.toUpperCase(), row]),
    );

    const merged = new Map<
      string,
      { classId: string; subjectId: string; weeklyPeriods: number }
    >();
    for (const row of KURIKULUM_2026_2027) {
      const classRow = classByLabel.get(normalize(row.classLabel));
      if (!classRow) {
        throw new Error(`Kelas "${row.classLabel}" tidak ditemukan.`);
      }
      const subjectRow = subjectByCode.get(row.subjectCode.toUpperCase());
      if (!subjectRow) {
        throw new Error(`Mapel "${row.subjectCode}" tidak ditemukan.`);
      }
      const key = `${classRow.id}|${subjectRow.id}`;
      const current = merged.get(key);
      if (current) current.weeklyPeriods += row.weeklyPeriods;
      else
        merged.set(key, {
          classId: classRow.id,
          subjectId: subjectRow.id,
          weeklyPeriods: row.weeklyPeriods,
        });
    }
    const entries = [...merged.values()];

    const result = await db.transaction(async (tx) => {
      const classIds = [...new Set(entries.map((entry) => entry.classId))];
      const subjectIds = [...new Set(entries.map((entry) => entry.subjectId))];

      const existingRows = await tx
        .select({
          id: classSubjects.id,
          classId: classSubjects.classId,
          subjectId: classSubjects.subjectId,
          weeklyPeriods: classSubjects.weeklyPeriods,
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
              .where(
                inArray(teachingAssignments.classSubjectId, existingIds),
              )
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
          });
          created += 1;
          continue;
        }
        const assigned = assignedByClassSubject.get(existing.id) ?? 0;
        if (entry.weeklyPeriods < assigned) {
          throw new Error(
            `JP baru lebih kecil dari JP guru (${assigned}) pada classSubject ${existing.id}.`,
          );
        }
        if (entry.weeklyPeriods === existing.weeklyPeriods) {
          unchanged += 1;
          continue;
        }
        await tx
          .update(classSubjects)
          .set({ weeklyPeriods: entry.weeklyPeriods, updatedAt: new Date() })
          .where(eq(classSubjects.id, existing.id));
        updated += 1;
      }

      await writeAudit(tx, {
        actorId,
        action: "class_subject.import",
        entityType: "class_subject",
        payload: {
          academicYearId: year.id,
          created,
          updated,
          unchanged,
          totalEntries: entries.length,
          classCount: classIds.length,
          source: "docs/JUMLAH MAPEL.xlsx",
        },
      });

      return { created, updated, unchanged };
    });

    console.log(
      `Import ${year.name}: ${result.created} ditambahkan, ${result.updated} diperbarui, ${result.unchanged} tetap, ${entries.length} baris.`,
    );

    const totals = new Map<string, number>();
    for (const entry of entries) {
      const classRow = classRows.find((row) => row.id === entry.classId);
      if (!classRow) continue;
      const label = [classRow.gradeLevel, classRow.departmentCode, classRow.section]
        .filter(Boolean)
        .join(" ");
      totals.set(label, (totals.get(label) ?? 0) + entry.weeklyPeriods);
    }
    for (const [label, total] of [...totals].sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      console.log(`  ${label}: ${total} JP`);
    }
  } finally {
    await (
      db as unknown as { $client: { end: () => Promise<void> } }
    ).$client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
