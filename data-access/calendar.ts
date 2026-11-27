import "server-only";

import {
  and,
  asc,
  count,
  eq,
  gte,
  isNull,
  lte,
  ne,
} from "drizzle-orm";

import {
  academicYears,
  journals,
  schedules,
  semesterCalendarEvents,
  semesters,
} from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import type { CalendarEventInput } from "@/lib/validators/calendar";

export type CalendarEventRow = {
  id: string;
  semesterId: string;
  startDate: string;
  endDate: string;
  name: string;
  kind: "HOLIDAY" | "EXAM" | "EVENT" | "OTHER";
  affectsJournal: boolean;
  note: string | null;
};

async function getSemesterRange(semesterId: string) {
  const [row] = await getDb()
    .select({
      id: semesters.id,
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
  if (!row) throw new NotFoundError("Semester tidak ditemukan.");
  return row;
}

async function validateEvent(
  input: CalendarEventInput,
  excludeId?: string,
) {
  const semester = await getSemesterRange(input.semesterId);
  if (
    input.startDate < semester.startDate ||
    input.endDate > semester.endDate
  ) {
    throw new ValidationError(
      `Tanggal event harus berada di dalam rentang semester (${semester.startDate} s/d ${semester.endDate}).`,
    );
  }

  const [overlap] = await getDb()
    .select({
      id: semesterCalendarEvents.id,
      name: semesterCalendarEvents.name,
      startDate: semesterCalendarEvents.startDate,
      endDate: semesterCalendarEvents.endDate,
    })
    .from(semesterCalendarEvents)
    .where(
      and(
        eq(semesterCalendarEvents.semesterId, input.semesterId),
        excludeId ? ne(semesterCalendarEvents.id, excludeId) : undefined,
        lte(semesterCalendarEvents.startDate, input.endDate),
        gte(semesterCalendarEvents.endDate, input.startDate),
      ),
    )
    .limit(1);
  if (overlap) {
    throw new ConflictError(
      `Rentang tanggal bertabrakan dengan "${overlap.name}" (${overlap.startDate} s/d ${overlap.endDate}).`,
    );
  }
}

export async function listCalendarEvents(semesterId: string) {
  return getDb()
    .select({
      id: semesterCalendarEvents.id,
      semesterId: semesterCalendarEvents.semesterId,
      startDate: semesterCalendarEvents.startDate,
      endDate: semesterCalendarEvents.endDate,
      name: semesterCalendarEvents.name,
      kind: semesterCalendarEvents.kind,
      affectsJournal: semesterCalendarEvents.affectsJournal,
      note: semesterCalendarEvents.note,
    })
    .from(semesterCalendarEvents)
    .where(eq(semesterCalendarEvents.semesterId, semesterId))
    .orderBy(
      asc(semesterCalendarEvents.startDate),
      asc(semesterCalendarEvents.name),
    );
}

export async function getCalendarEventForDate(
  semesterId: string,
  date: string,
  options?: { affectsJournalOnly?: boolean },
) {
  const [row] = await getDb()
    .select({
      id: semesterCalendarEvents.id,
      name: semesterCalendarEvents.name,
      startDate: semesterCalendarEvents.startDate,
      endDate: semesterCalendarEvents.endDate,
      kind: semesterCalendarEvents.kind,
      affectsJournal: semesterCalendarEvents.affectsJournal,
      note: semesterCalendarEvents.note,
    })
    .from(semesterCalendarEvents)
    .where(
      and(
        eq(semesterCalendarEvents.semesterId, semesterId),
        lte(semesterCalendarEvents.startDate, date),
        gte(semesterCalendarEvents.endDate, date),
        options?.affectsJournalOnly
          ? eq(semesterCalendarEvents.affectsJournal, true)
          : undefined,
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function countJournalsInRange(
  semesterId: string,
  startDate: string,
  endDate: string,
) {
  const [row] = await getDb()
    .select({ total: count(journals.id) })
    .from(journals)
    .innerJoin(schedules, eq(journals.scheduleId, schedules.id))
    .where(
      and(
        eq(schedules.semesterId, semesterId),
        gte(journals.date, startDate),
        lte(journals.date, endDate),
        isNull(schedules.deletedAt),
      ),
    );
  return Number(row?.total ?? 0);
}

export async function createCalendarEvent(
  input: CalendarEventInput,
  actorId: string,
) {
  await validateEvent(input);
  const db = getDbPool();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(semesterCalendarEvents)
      .values({
        semesterId: input.semesterId,
        startDate: input.startDate,
        endDate: input.endDate,
        name: input.name,
        kind: input.kind,
        affectsJournal: input.affectsJournal,
        note: input.note ?? null,
        createdBy: actorId,
      })
      .returning();
    await writeAudit(tx, {
      actorId,
      action: "calendar_event.create",
      entityType: "calendar_event",
      entityId: row.id,
      payload: input,
    });
    return row;
  });
}

export async function updateCalendarEvent(
  id: string,
  input: CalendarEventInput,
  actorId: string,
) {
  const [existing] = await getDb()
    .select({ id: semesterCalendarEvents.id })
    .from(semesterCalendarEvents)
    .where(eq(semesterCalendarEvents.id, id))
    .limit(1);
  if (!existing) throw new NotFoundError("Event kalender tidak ditemukan.");
  await validateEvent(input, id);

  const db = getDbPool();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(semesterCalendarEvents)
      .set({
        startDate: input.startDate,
        endDate: input.endDate,
        name: input.name,
        kind: input.kind,
        affectsJournal: input.affectsJournal,
        note: input.note ?? null,
        updatedAt: new Date(),
      })
      .where(eq(semesterCalendarEvents.id, id))
      .returning();
    await writeAudit(tx, {
      actorId,
      action: "calendar_event.update",
      entityType: "calendar_event",
      entityId: id,
      payload: input,
    });
    return row;
  });
}

export async function deleteCalendarEvent(id: string, actorId: string) {
  const [existing] = await getDb()
    .select()
    .from(semesterCalendarEvents)
    .where(eq(semesterCalendarEvents.id, id))
    .limit(1);
  if (!existing) throw new NotFoundError("Event kalender tidak ditemukan.");

  const db = getDbPool();
  await db.transaction(async (tx) => {
    await tx
      .delete(semesterCalendarEvents)
      .where(eq(semesterCalendarEvents.id, id));
    await writeAudit(tx, {
      actorId,
      action: "calendar_event.delete",
      entityType: "calendar_event",
      entityId: id,
      payload: {
        name: existing.name,
        startDate: existing.startDate,
        endDate: existing.endDate,
      },
    });
  });
}
