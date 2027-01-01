import "server-only";

import { asc, eq } from "drizzle-orm";

import { sessionPatterns } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";
import {
  ConflictError,
  isUniqueViolation,
  NotFoundError,
} from "@/lib/errors";
import type { SessionPatternGroupInput } from "@/lib/validators/curriculum";

export type SessionPatternRow = {
  id: string;
  weeklyPeriods: number;
  sizes: number[];
  sortOrder: number;
};

export type SessionPatternGroup = {
  weeklyPeriods: number;
  patterns: number[][];
  patternIds: string[];
};

export function normalizePatternSizes(sizes: number[]) {
  return [...sizes].sort((a, b) => b - a);
}

function normalizePatterns(patterns: number[][]) {
  return patterns.map(normalizePatternSizes);
}

export async function listSessionPatterns(): Promise<SessionPatternRow[]> {
  const rows = await getDb()
    .select({
      id: sessionPatterns.id,
      weeklyPeriods: sessionPatterns.weeklyPeriods,
      sizes: sessionPatterns.sizes,
      sortOrder: sessionPatterns.sortOrder,
    })
    .from(sessionPatterns)
    .orderBy(
      asc(sessionPatterns.weeklyPeriods),
      asc(sessionPatterns.sortOrder),
      asc(sessionPatterns.createdAt),
    );
  return rows.map((row) => ({
    ...row,
    sizes: normalizePatternSizes(row.sizes),
  }));
}

export async function listSessionPatternGroups(): Promise<
  SessionPatternGroup[]
> {
  const rows = await listSessionPatterns();
  const groups = new Map<number, SessionPatternGroup>();
  for (const row of rows) {
    const group = groups.get(row.weeklyPeriods) ?? {
      weeklyPeriods: row.weeklyPeriods,
      patterns: [],
      patternIds: [],
    };
    group.patterns.push(row.sizes);
    group.patternIds.push(row.id);
    groups.set(row.weeklyPeriods, group);
  }
  return [...groups.values()].sort(
    (a, b) => a.weeklyPeriods - b.weeklyPeriods,
  );
}

export async function listSessionPatternsByWeeklyPeriods() {
  const rows = await listSessionPatterns();
  const map = new Map<number, number[][]>();
  for (const row of rows) {
    const list = map.get(row.weeklyPeriods) ?? [];
    list.push(row.sizes);
    map.set(row.weeklyPeriods, list);
  }
  return map;
}

export async function createSessionPatternGroup(
  input: SessionPatternGroupInput,
  actorId: string,
) {
  const patterns = normalizePatterns(input.patterns);
  try {
    const db = getDbPool();
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: sessionPatterns.id })
        .from(sessionPatterns)
        .where(eq(sessionPatterns.weeklyPeriods, input.weeklyPeriods))
        .limit(1);
      if (existing.length > 0) {
        throw new ConflictError(
          `Pola sesi untuk ${input.weeklyPeriods} JP sudah ada. Gunakan Ubah untuk menambah atau mengganti opsinya.`,
        );
      }

      const inserted = await tx
        .insert(sessionPatterns)
        .values(
          patterns.map((sizes, index) => ({
            weeklyPeriods: input.weeklyPeriods,
            sizes,
            sortOrder: index,
          })),
        )
        .returning();
      await writeAudit(tx, {
        actorId,
        action: "session_pattern.create",
        entityType: "session_pattern",
        entityId: inserted[0]?.id ?? null,
        payload: {
          weeklyPeriods: input.weeklyPeriods,
          patterns: inserted.map((row) => ({
            id: row.id,
            sizes: row.sizes,
            sortOrder: row.sortOrder,
          })),
        },
      });
      return inserted;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(
        "Pola sesi tersebut sudah ada untuk jumlah JP ini.",
      );
    }
    throw error;
  }
}

export async function updateSessionPatternGroup(
  input: SessionPatternGroupInput,
  actorId: string,
) {
  const patterns = normalizePatterns(input.patterns);
  try {
    const db = getDbPool();
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(sessionPatterns)
        .where(eq(sessionPatterns.weeklyPeriods, input.weeklyPeriods))
        .orderBy(
          asc(sessionPatterns.sortOrder),
          asc(sessionPatterns.createdAt),
        )
        .for("update");
      if (existing.length === 0) {
        throw new NotFoundError(
          `Pola sesi untuk ${input.weeklyPeriods} JP tidak ditemukan.`,
        );
      }

      await tx
        .delete(sessionPatterns)
        .where(eq(sessionPatterns.weeklyPeriods, input.weeklyPeriods));
      const inserted = await tx
        .insert(sessionPatterns)
        .values(
          patterns.map((sizes, index) => ({
            weeklyPeriods: input.weeklyPeriods,
            sizes,
            sortOrder: index,
          })),
        )
        .returning();
      await writeAudit(tx, {
        actorId,
        action: "session_pattern.update",
        entityType: "session_pattern",
        entityId: existing[0]?.id ?? null,
        payload: {
          weeklyPeriods: input.weeklyPeriods,
          before: existing.map((row) => ({
            id: row.id,
            sizes: row.sizes,
            sortOrder: row.sortOrder,
          })),
          after: inserted.map((row) => ({
            id: row.id,
            sizes: row.sizes,
            sortOrder: row.sortOrder,
          })),
        },
      });
      return inserted;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(
        "Pola sesi tersebut sudah ada untuk jumlah JP ini.",
      );
    }
    throw error;
  }
}

export async function deleteSessionPatternGroup(
  weeklyPeriods: number,
  actorId: string,
) {
  const db = getDbPool();
  await db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(sessionPatterns)
      .where(eq(sessionPatterns.weeklyPeriods, weeklyPeriods))
      .orderBy(
        asc(sessionPatterns.sortOrder),
        asc(sessionPatterns.createdAt),
      )
      .for("update");
    if (existing.length === 0) {
      throw new NotFoundError(
        `Pola sesi untuk ${weeklyPeriods} JP tidak ditemukan.`,
      );
    }
    await tx
      .delete(sessionPatterns)
      .where(eq(sessionPatterns.weeklyPeriods, weeklyPeriods));
    await writeAudit(tx, {
      actorId,
      action: "session_pattern.delete",
      entityType: "session_pattern",
      entityId: existing[0]?.id ?? null,
      payload: {
        weeklyPeriods,
        patterns: existing.map((row) => ({
          id: row.id,
          sizes: row.sizes,
          sortOrder: row.sortOrder,
        })),
      },
    });
  });
}
