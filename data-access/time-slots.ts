import "server-only";

import {
  and,
  asc,
  count,
  eq,
  gt,
  isNull,
  lt,
  ne,
} from "drizzle-orm";
import type { z } from "zod";

import { academicYears, schedules, semesters, timeSlots } from "@/db/schema";
import { DAY_NAMES } from "@/db/schema/enums";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";
import { DEFAULT_TIME_SLOTS } from "@/lib/default-time-slots";
import { ConflictError, NotFoundError } from "@/lib/errors";
import type { timeSlotSchema } from "@/lib/validators/schedule";

export type TimeSlotInput = z.infer<typeof timeSlotSchema>;

function normalizeTime(value: string) {
  return value.length === 5 ? `${value}:00` : value;
}

async function assertSemesterExists(semesterId: string) {
  const [row] = await getDb()
    .select({ id: semesters.id })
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
}

export async function listTimeSlots(semesterId: string, dayOfWeek?: number) {
  return getDb()
    .select({
      id: timeSlots.id,
      semesterId: timeSlots.semesterId,
      dayOfWeek: timeSlots.dayOfWeek,
      label: timeSlots.label,
      kind: timeSlots.kind,
      periodNumber: timeSlots.periodNumber,
      startTime: timeSlots.startTime,
      endTime: timeSlots.endTime,
    })
    .from(timeSlots)
    .where(
      and(
        eq(timeSlots.semesterId, semesterId),
        dayOfWeek ? eq(timeSlots.dayOfWeek, dayOfWeek) : undefined,
      ),
    )
    .orderBy(
      asc(timeSlots.dayOfWeek),
      asc(timeSlots.startTime),
      asc(timeSlots.periodNumber),
    );
}

export async function listTimeSlotsForDay(
  semesterId: string,
  dayOfWeek: number,
) {
  return listTimeSlots(semesterId, dayOfWeek);
}

export async function listSemesterTimeSlotCounts() {
  const rows = await getDb()
    .select({
      semesterId: timeSlots.semesterId,
      total: count(timeSlots.id),
    })
    .from(timeSlots)
    .groupBy(timeSlots.semesterId);
  return new Map(
    rows.map((row) => [row.semesterId, Number(row.total ?? 0)] as const),
  );
}

export async function getLessonPeriodsByDay(semesterId: string) {
  const rows = await getDb()
    .select({
      dayOfWeek: timeSlots.dayOfWeek,
      periodNumber: timeSlots.periodNumber,
    })
    .from(timeSlots)
    .where(
      and(eq(timeSlots.semesterId, semesterId), eq(timeSlots.kind, "LESSON")),
    );
  const map = new Map<number, Set<number>>();
  for (const row of rows) {
    if (row.periodNumber === null) continue;
    const set = map.get(row.dayOfWeek) ?? new Set<number>();
    set.add(row.periodNumber);
    map.set(row.dayOfWeek, set);
  }
  return map;
}

export async function getTimeSlotById(id: string) {
  const [row] = await getDb()
    .select()
    .from(timeSlots)
    .where(eq(timeSlots.id, id))
    .limit(1);
  return row ?? null;
}

async function validateTimeSlot(input: TimeSlotInput, excludeId?: string) {
  await assertSemesterExists(input.semesterId);

  const conflict = await getDb()
    .select({
      id: timeSlots.id,
      label: timeSlots.label,
      startTime: timeSlots.startTime,
      endTime: timeSlots.endTime,
    })
    .from(timeSlots)
    .where(
      and(
        eq(timeSlots.semesterId, input.semesterId),
        eq(timeSlots.dayOfWeek, input.dayOfWeek),
        excludeId ? ne(timeSlots.id, excludeId) : undefined,
        lt(timeSlots.startTime, normalizeTime(input.endTime)),
        gt(timeSlots.endTime, normalizeTime(input.startTime)),
      ),
    )
    .limit(1);

  if (conflict[0]) {
    throw new ConflictError(
      `Jam bertabrakan dengan "${conflict[0].label}" (${conflict[0].startTime.slice(0, 5)}–${conflict[0].endTime.slice(0, 5)}) pada hari ${DAY_NAMES[input.dayOfWeek - 1]}.`,
    );
  }
}

async function assertPeriodUnused(
  semesterId: string,
  dayOfWeek: number,
  periodNumber: number | null,
) {
  if (periodNumber === null) return;
  const [row] = await getDb()
    .select({ total: count(schedules.id) })
    .from(schedules)
    .where(
      and(
        eq(schedules.semesterId, semesterId),
        eq(schedules.dayOfWeek, dayOfWeek),
        eq(schedules.isActive, true),
        isNull(schedules.deletedAt),
        gt(schedules.periodEnd, periodNumber - 1),
        lt(schedules.periodStart, periodNumber + 1),
      ),
    );
  if (Number(row?.total ?? 0) > 0) {
    throw new ConflictError(
      "Jam ini masih dipakai jadwal pada hari tersebut. Pindahkan atau hapus jadwal terlebih dahulu.",
    );
  }
}

export async function createTimeSlot(input: TimeSlotInput, actorId: string) {
  await validateTimeSlot(input);
  const values = {
    ...input,
    periodNumber: input.kind === "LESSON" ? input.periodNumber : null,
    startTime: normalizeTime(input.startTime),
    endTime: normalizeTime(input.endTime),
  };
  const db = getDbPool();
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(timeSlots).values(values).returning();
    await writeAudit(tx, {
      actorId,
      action: "time_slot.create",
      entityType: "time_slot",
      entityId: row.id,
      payload: values,
    });
    return row;
  });
}

export async function updateTimeSlot(
  id: string,
  input: TimeSlotInput,
  actorId: string,
) {
  const existing = await getTimeSlotById(id);
  if (!existing) throw new NotFoundError("Jam tidak ditemukan.");
  const changesPeriod =
    existing.kind === "LESSON" &&
    existing.periodNumber !== null &&
    (existing.periodNumber !== (input.kind === "LESSON" ? input.periodNumber : null) ||
      existing.dayOfWeek !== input.dayOfWeek);
  if (changesPeriod) {
    await assertPeriodUnused(
      existing.semesterId,
      existing.dayOfWeek,
      existing.periodNumber,
    );
  }
  await validateTimeSlot(input, id);
  const values = {
    ...input,
    periodNumber: input.kind === "LESSON" ? input.periodNumber : null,
    startTime: normalizeTime(input.startTime),
    endTime: normalizeTime(input.endTime),
    updatedAt: new Date(),
  };
  const db = getDbPool();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(timeSlots)
      .set(values)
      .where(eq(timeSlots.id, id))
      .returning();
    await writeAudit(tx, {
      actorId,
      action: "time_slot.update",
      entityType: "time_slot",
      entityId: id,
      payload: values,
    });
    return row;
  });
}

export async function deleteTimeSlot(id: string, actorId: string) {
  const existing = await getTimeSlotById(id);
  if (!existing) throw new NotFoundError("Jam tidak ditemukan.");
  await assertPeriodUnused(
    existing.semesterId,
    existing.dayOfWeek,
    existing.periodNumber,
  );
  const db = getDbPool();
  await db.transaction(async (tx) => {
    await tx.delete(timeSlots).where(eq(timeSlots.id, id));
    await writeAudit(tx, {
      actorId,
      action: "time_slot.delete",
      entityType: "time_slot",
      entityId: id,
      payload: {
        semesterId: existing.semesterId,
        dayOfWeek: existing.dayOfWeek,
        label: existing.label,
        kind: existing.kind,
      },
    });
  });
}

export async function createDefaultTimeSlots(
  semesterId: string,
  dayOfWeek: number,
  actorId: string,
) {
  await assertSemesterExists(semesterId);
  const [existing] = await getDb()
    .select({ total: count(timeSlots.id) })
    .from(timeSlots)
    .where(
      and(
        eq(timeSlots.semesterId, semesterId),
        eq(timeSlots.dayOfWeek, dayOfWeek),
      ),
    );
  if (Number(existing?.total ?? 0) > 0) {
    throw new ConflictError(
      "Hari ini sudah memiliki susunan jam. Hapus atau ubah jam yang tersedia.",
    );
  }

  const values = DEFAULT_TIME_SLOTS.map((slot) => ({
    ...slot,
    semesterId,
    dayOfWeek,
    periodNumber: slot.kind === "LESSON" ? slot.periodNumber : null,
    startTime: normalizeTime(slot.startTime),
    endTime: normalizeTime(slot.endTime),
  }));

  const db = getDbPool();
  return db.transaction(async (tx) => {
    const rows = await tx.insert(timeSlots).values(values).returning();
    await writeAudit(tx, {
      actorId,
      action: "time_slot.seed_default",
      entityType: "semester",
      entityId: semesterId,
      payload: { total: rows.length, dayOfWeek },
    });
    return rows;
  });
}

export async function copyTimeSlotsFromDay(
  semesterId: string,
  sourceDay: number,
  targetDay: number,
  actorId: string,
) {
  if (sourceDay === targetDay) {
    throw new ConflictError("Hari sumber dan tujuan tidak boleh sama.");
  }
  const [sourceCount, targetCount] = await Promise.all([
    getDb()
      .select({ total: count(timeSlots.id) })
      .from(timeSlots)
      .where(
        and(
          eq(timeSlots.semesterId, semesterId),
          eq(timeSlots.dayOfWeek, sourceDay),
        ),
      ),
    getDb()
      .select({ total: count(timeSlots.id) })
      .from(timeSlots)
      .where(
        and(
          eq(timeSlots.semesterId, semesterId),
          eq(timeSlots.dayOfWeek, targetDay),
        ),
      ),
  ]);
  if (Number(sourceCount[0]?.total ?? 0) === 0) {
    throw new ConflictError("Hari sumber belum memiliki susunan jam.");
  }
  if (Number(targetCount[0]?.total ?? 0) > 0) {
    throw new ConflictError(
      "Hari tujuan sudah memiliki susunan jam. Hapus terlebih dahulu.",
    );
  }

  const sourceSlots = await listTimeSlotsForDay(semesterId, sourceDay);
  const db = getDbPool();
  return db.transaction(async (tx) => {
    const rows = await tx
      .insert(timeSlots)
      .values(
        sourceSlots.map((slot) => ({
          semesterId,
          dayOfWeek: targetDay,
          label: slot.label,
          kind: slot.kind,
          periodNumber: slot.periodNumber,
          startTime: slot.startTime,
          endTime: slot.endTime,
        })),
      )
      .returning();
    await writeAudit(tx, {
      actorId,
      action: "time_slot.copy_day",
      entityType: "semester",
      entityId: semesterId,
      payload: { sourceDay, targetDay, total: rows.length },
    });
    return rows;
  });
}
