import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lt,
  lte,
  or,
} from "drizzle-orm";

import { auditLogs, users } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { getDb, getDbPool } from "@/lib/db";
import {
  likePattern,
  normalizePagination,
  paginated,
  type Paginated,
  type SortDirection,
} from "@/lib/pagination";

export type AuditLogFilters = {
  q?: string;
  action?: string;
  entityType?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: "createdAt" | "actor" | "action" | "entityType";
  dir?: SortDirection;
  page?: number;
  perPage?: number;
};

function auditConditions(filters: AuditLogFilters) {
  const pattern = filters.q ? likePattern(filters.q) : undefined;
  return [
    filters.action ? eq(auditLogs.action, filters.action) : undefined,
    filters.entityType
      ? eq(auditLogs.entityType, filters.entityType)
      : undefined,
    filters.dateFrom
      ? gte(auditLogs.createdAt, new Date(`${filters.dateFrom}T00:00:00+07:00`))
      : undefined,
    filters.dateTo
      ? lte(auditLogs.createdAt, new Date(`${filters.dateTo}T23:59:59.999+07:00`))
      : undefined,
    pattern
      ? or(
          ilike(users.name, pattern),
          ilike(auditLogs.action, pattern),
          ilike(auditLogs.entityType, pattern),
          ilike(auditLogs.entityId, pattern),
        )
      : undefined,
  ];
}

export async function listAuditLogs(filters?: AuditLogFilters) {
  const conditions = auditConditions(filters ?? {});
  return getDb()
    .select({
      id: auditLogs.id,
      actorName: users.name,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      payload: auditLogs.payload,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .innerJoin(users, eq(auditLogs.actorId, users.id))
    .where(and(...conditions))
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);
}

export async function listAuditLogsPaged(
  filters: AuditLogFilters,
): Promise<
  Paginated<Awaited<ReturnType<typeof listAuditLogs>>[number]>
> {
  const db = getDb();
  const perPage = filters.perPage ?? 20;
  const page = filters.page ?? 1;
  const conditions = auditConditions(filters);

  const [totalRow] = await db
    .select({ total: count(auditLogs.id) })
    .from(auditLogs)
    .innerJoin(users, eq(auditLogs.actorId, users.id))
    .where(and(...conditions));
  const total = Number(totalRow?.total ?? 0);
  const meta = normalizePagination(total, page, perPage);

  const sort = filters.sort ?? "createdAt";
  const dir = filters.dir ?? "desc";
  const sortColumn =
    sort === "actor"
      ? users.name
      : sort === "action"
        ? auditLogs.action
        : sort === "entityType"
          ? auditLogs.entityType
          : auditLogs.createdAt;

  const rows = await db
    .select({
      id: auditLogs.id,
      actorName: users.name,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      payload: auditLogs.payload,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .innerJoin(users, eq(auditLogs.actorId, users.id))
    .where(and(...conditions))
    .orderBy(dir === "asc" ? asc(sortColumn) : desc(sortColumn))
    .limit(perPage)
    .offset(meta.offset);

  return paginated(rows, total, meta.page, perPage);
}

export async function listAuditFilterOptions() {
  const db = getDb();
  const [actions, entityTypes] = await Promise.all([
    db
      .selectDistinct({ value: auditLogs.action })
      .from(auditLogs)
      .orderBy(asc(auditLogs.action)),
    db
      .selectDistinct({ value: auditLogs.entityType })
      .from(auditLogs)
      .orderBy(asc(auditLogs.entityType)),
  ]);
  return {
    actions: actions.map((row) => row.value),
    entityTypes: entityTypes.map((row) => row.value),
  };
}

const DELETE_CHUNK = 2000;

async function deleteAuditIds(
  tx: Parameters<Parameters<ReturnType<typeof getDbPool>["transaction"]>[0]>[0],
  ids: string[],
) {
  for (let index = 0; index < ids.length; index += DELETE_CHUNK) {
    await tx
      .delete(auditLogs)
      .where(inArray(auditLogs.id, ids.slice(index, index + DELETE_CHUNK)));
  }
}

async function auditIdsByFilters(filters: AuditLogFilters) {
  const conditions = auditConditions(filters);
  const rows = await getDb()
    .select({ id: auditLogs.id })
    .from(auditLogs)
    .innerJoin(users, eq(auditLogs.actorId, users.id))
    .where(and(...conditions));
  return rows.map((row) => row.id);
}

export async function deleteAuditLog(id: string, actorId: string) {
  const [existing] = await getDb()
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(eq(auditLogs.id, id))
    .limit(1);
  if (!existing) return { deleted: 0 };

  await getDbPool().transaction(async (tx) => {
    await tx.delete(auditLogs).where(eq(auditLogs.id, id));
    await writeAudit(tx, {
      actorId,
      action: "audit.delete",
      entityType: "audit_log",
      entityId: id,
      payload: {
        action: existing.action,
        entityType: existing.entityType,
        entityId: existing.entityId,
        createdAt: existing.createdAt,
      },
    });
  });

  return { deleted: 1 };
}

export async function deleteAuditLogsByFilters(
  filters: AuditLogFilters,
  actorId: string,
) {
  const ids = await auditIdsByFilters(filters);
  if (ids.length === 0) return { deleted: 0 };

  await getDbPool().transaction(async (tx) => {
    await deleteAuditIds(tx, ids);
    await writeAudit(tx, {
      actorId,
      action: "audit.purge",
      entityType: "audit_log",
      payload: {
        mode: "filter",
        count: ids.length,
        filters: {
          q: filters.q,
          action: filters.action,
          entityType: filters.entityType,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
        },
      },
    });
  });

  return { deleted: ids.length };
}

export async function purgeAuditLogsOlderThan(
  months: number,
  actorId: string,
) {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);

  const [totalRow] = await getDb()
    .select({ total: count(auditLogs.id) })
    .from(auditLogs)
    .where(lt(auditLogs.createdAt, cutoff));
  const total = Number(totalRow?.total ?? 0);
  if (total === 0) return { deleted: 0, cutoff };

  await getDbPool().transaction(async (tx) => {
    await tx.delete(auditLogs).where(lt(auditLogs.createdAt, cutoff));
    await writeAudit(tx, {
      actorId,
      action: "audit.purge",
      entityType: "audit_log",
      payload: { mode: "retention", months, cutoff, count: total },
    });
  });

  return { deleted: total, cutoff };
}
