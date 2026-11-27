import "server-only";

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { schedules, semesterDays } from "@/db/schema";
import { DAY_NAMES } from "@/db/schema/enums";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";
import { ConflictError } from "@/lib/errors";

const DEFAULT_ACTIVE_DAYS = [1, 2, 3, 4, 5];

function defaultDays() {
  return Array.from({ length: 7 }, (_, index) => {
    const dayOfWeek = index + 1;
    return {
      dayOfWeek,
      isActive: DEFAULT_ACTIVE_DAYS.includes(dayOfWeek),
    };
  });
}

export async function ensureSemesterDays(semesterId: string) {
  await getDb()
    .insert(semesterDays)
    .values(
      defaultDays().map((day) => ({
        semesterId,
        dayOfWeek: day.dayOfWeek,
        isActive: day.isActive,
      })),
    )
    .onConflictDoNothing();
}

export async function listSemesterDays(semesterId: string) {
  return getDb()
    .select({
      semesterId: semesterDays.semesterId,
      dayOfWeek: semesterDays.dayOfWeek,
      isActive: semesterDays.isActive,
    })
    .from(semesterDays)
    .where(eq(semesterDays.semesterId, semesterId))
    .orderBy(asc(semesterDays.dayOfWeek));
}

export async function getActiveDays(semesterId: string) {
  const rows = await listSemesterDays(semesterId);
  return rows
    .filter((row) => row.isActive)
    .map((row) => row.dayOfWeek);
}

export async function updateSemesterDays(
  semesterId: string,
  activeDays: number[],
  actorId: string,
) {
  const normalized = [...new Set(activeDays)]
    .filter((day) => day >= 1 && day <= 7)
    .sort((a, b) => a - b);
  const active = new Set(normalized);
  const deactivating = [1, 2, 3, 4, 5, 6, 7].filter((day) => !active.has(day));

  const db = getDbPool();
  return db.transaction(async (tx) => {
    if (deactivating.length > 0) {
      const usedDays = await tx
        .selectDistinct({ dayOfWeek: schedules.dayOfWeek })
        .from(schedules)
        .where(
          and(
            eq(schedules.semesterId, semesterId),
            inArray(schedules.dayOfWeek, deactivating),
            eq(schedules.isActive, true),
            isNull(schedules.deletedAt),
          ),
        );
      if (usedDays.length > 0) {
        const labels = usedDays
          .map((row) => DAY_NAMES[row.dayOfWeek - 1])
          .join(", ");
        throw new ConflictError(
          `Hari ${labels} masih memiliki jadwal. Pindahkan atau hapus jadwal tersebut sebelum menonaktifkan hari.`,
        );
      }
    }

    await tx
      .insert(semesterDays)
      .values(
        Array.from({ length: 7 }, (_, index) => ({
          semesterId,
          dayOfWeek: index + 1,
          isActive: active.has(index + 1),
        })),
      )
      .onConflictDoUpdate({
        target: [semesterDays.semesterId, semesterDays.dayOfWeek],
        set: {
          isActive: sql`excluded.is_active`,
          updatedAt: new Date(),
        },
      });

    await writeAudit(tx, {
      actorId,
      action: "semester_days.update",
      entityType: "semester",
      entityId: semesterId,
      payload: { activeDays: normalized },
    });

    return normalized;
  });
}
