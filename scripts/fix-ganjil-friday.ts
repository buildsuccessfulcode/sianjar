import "./load-env";

import { and, eq, gt, isNull } from "drizzle-orm";

import { semesters, schedules, timeSlots, userRoles, users } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";

const DAY_FRIDAY = 5;
const MAX_FRIDAY_PERIODS = 5;

async function findActorId() {
  const preferredEmail = process.env.SEED_ADMIN_EMAIL;
  if (preferredEmail) {
    const [preferred] = await getDb()
      .select({ id: users.id })
      .from(users)
      .innerJoin(userRoles, eq(userRoles.userId, users.id))
      .where(
        and(
          eq(users.email, preferredEmail),
          eq(userRoles.role, "ADMIN"),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);
    if (preferred) return preferred.id;
  }

  const [admin] = await getDb()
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

  if (!admin) {
    throw new Error("Tidak ada user ADMIN untuk dicatat sebagai aktor audit.");
  }
  return admin.id;
}

async function main() {
  const [semester] = await getDb()
    .select({ id: semesters.id, name: semesters.name })
    .from(semesters)
    .where(and(eq(semesters.name, "GANJIL"), eq(semesters.isActive, true)))
    .limit(1);

  if (!semester) {
    throw new Error("Semester GANJIL aktif tidak ditemukan.");
  }

  const [conflict] = await getDb()
    .select({ id: schedules.id })
    .from(schedules)
    .where(
      and(
        eq(schedules.semesterId, semester.id),
        eq(schedules.dayOfWeek, DAY_FRIDAY),
        gt(schedules.periodEnd, MAX_FRIDAY_PERIODS),
        isNull(schedules.deletedAt),
      ),
    )
    .limit(1);

  if (conflict) {
    throw new Error(
      "Ada jadwal Jumat yang memakai jam di atas 5. Hapus/pindahkan jadwal tersebut terlebih dahulu.",
    );
  }

  const extraSlots = await getDb()
    .select({
      id: timeSlots.id,
      periodNumber: timeSlots.periodNumber,
    })
    .from(timeSlots)
    .where(
      and(
        eq(timeSlots.semesterId, semester.id),
        eq(timeSlots.dayOfWeek, DAY_FRIDAY),
        eq(timeSlots.kind, "LESSON"),
        gt(timeSlots.periodNumber, MAX_FRIDAY_PERIODS),
      ),
    );

  if (extraSlots.length === 0) {
    console.log(
      "Tidak ada perubahan: Jumat GANJIL sudah maksimal 5 JP pelajaran.",
    );
    return;
  }

  const periods = extraSlots
    .map((slot) => slot.periodNumber)
    .filter((period): period is number => period !== null)
    .sort((a, b) => a - b);
  const actorId = await findActorId();

  await getDbPool().transaction(async (tx) => {
    await tx
      .delete(timeSlots)
      .where(
        and(
          eq(timeSlots.semesterId, semester.id),
          eq(timeSlots.dayOfWeek, DAY_FRIDAY),
          eq(timeSlots.kind, "LESSON"),
          gt(timeSlots.periodNumber, MAX_FRIDAY_PERIODS),
        ),
      );

    await writeAudit(tx, {
      actorId,
      action: "time_slot.delete_bulk",
      entityType: "semester",
      entityId: semester.id,
      payload: {
        semester: semester.name,
        dayOfWeek: DAY_FRIDAY,
        periods,
        count: extraSlots.length,
        note: "Menyamakan Jumat GANJIL menjadi 5 JP.",
      },
    });
  });

  console.log(
    `Selesai: menghapus ${extraSlots.length} slot Jumat GANJIL (jam ${periods.join(", ")}).`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
