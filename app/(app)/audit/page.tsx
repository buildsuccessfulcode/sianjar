import type { Metadata } from "next";
import { History, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterBar } from "@/components/ui/filter-bar";
import { Field, Input, Select } from "@/components/ui/form";
import { ListQueryHidden } from "@/components/ui/list-query-hidden";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchField } from "@/components/ui/search-field";
import { SortableHead } from "@/components/ui/sortable-head";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  listAuditFilterOptions,
  listAuditLogsPaged,
} from "@/data-access/audit";
import { formatDateTimeId } from "@/lib/date";
import { requirePagePermission } from "@/lib/dal";
import {
  buildListHref,
  parsePage,
  parsePerPage,
  resolveDirection,
  resolveSort,
} from "@/lib/pagination";
import { hasPermission } from "@/lib/permissions";
import {
  bulkDeleteAuditLogsAction,
  deleteAuditLogAction,
  purgeAuditLogsAction,
} from "./actions";

export const metadata: Metadata = { title: "Audit Log" };
export const dynamic = "force-dynamic";

const sortOptions = ["createdAt", "actor", "action", "entityType"] as const;
const BASE_PATH = "/audit";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePagePermission("read:audit_log");
  const canDelete = hasPermission(user.roles, "delete:audit_log");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : undefined;
  const action = typeof params.action === "string" ? params.action : undefined;
  const entityType =
    typeof params.entityType === "string" ? params.entityType : undefined;
  const dateFrom =
    typeof params.dateFrom === "string" ? params.dateFrom : undefined;
  const dateTo = typeof params.dateTo === "string" ? params.dateTo : undefined;
  const sort = resolveSort(params.sort, sortOptions, "createdAt");
  const dir = resolveDirection(params.dir, "desc");
  const page = parsePage(params.page);
  const perPage = parsePerPage(params.perPage);
  const hasFilters = Boolean(q || action || entityType || dateFrom || dateTo);
  const returnTo = buildListHref(BASE_PATH, params);

  const [result, options] = await Promise.all([
    listAuditLogsPaged({
      q,
      action,
      entityType,
      dateFrom,
      dateTo,
      sort,
      dir,
      page,
      perPage,
    }),
    listAuditFilterOptions(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Log"
        description="Catatan aksi kritis: jadwal, promosi, aktivasi tahun ajaran/semester, kurikulum, penilaian, dan pemeliharaan jam. Admin dapat menghapus log lama."
      />

      <FilterBar
        resetHref={BASE_PATH}
        description="Cari aktor/aksi/entitas dan saring berdasarkan rentang tanggal."
        formClassName="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      >
        <ListQueryHidden perPage={perPage} sort={sort} dir={dir} />
        <SearchField
          defaultValue={q}
          placeholder="Cari aktor, aksi, entitas..."
        />
        <Field label="Aksi" htmlFor="action">
          <Select id="action" name="action" defaultValue={action ?? ""}>
            <option value="">Semua aksi</option>
            {options.actions.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Entitas" htmlFor="entityType">
          <Select
            id="entityType"
            name="entityType"
            defaultValue={entityType ?? ""}
          >
            <option value="">Semua entitas</option>
            {options.entityTypes.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Dari" htmlFor="dateFrom">
          <Input
            id="dateFrom"
            name="dateFrom"
            type="date"
            defaultValue={dateFrom}
          />
        </Field>
        <Field label="Sampai" htmlFor="dateTo">
          <Input
            id="dateTo"
            name="dateTo"
            type="date"
            defaultValue={dateTo}
          />
        </Field>
      </FilterBar>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            <History className="h-4 w-4" />
            Riwayat Audit
            <Badge variant="neutral">{result.total} data</Badge>
          </h2>
          {canDelete ? (
            <div className="flex flex-wrap items-end gap-2">
              <form action={purgeAuditLogsAction} className="flex items-end gap-2">
                <input type="hidden" name="returnTo" value={returnTo} />
                <label className="text-xs font-medium text-slate-500">
                  Bersihkan lebih dari
                  <Select
                    name="months"
                    defaultValue="12"
                    aria-label="Rentang retensi audit"
                    className="mt-1 h-9 py-1 text-sm"
                  >
                    <option value="3">3 bulan</option>
                    <option value="6">6 bulan</option>
                    <option value="12">12 bulan</option>
                    <option value="24">24 bulan</option>
                  </Select>
                </label>
                <ConfirmSubmit
                  variant="secondary"
                  size="sm"
                  confirmLabel="Ya, bersihkan"
                  pendingText="Membersihkan..."
                  title="Bersihkan audit lama?"
                  message="Audit log yang lebih lama dari rentang ini akan dihapus permanen. Tindakan ini dicatat sebagai satu entri audit."
                >
                  Bersihkan
                </ConfirmSubmit>
              </form>
              {hasFilters ? (
                <form action={bulkDeleteAuditLogsAction}>
                  <input type="hidden" name="returnTo" value={returnTo} />
                  <input type="hidden" name="q" value={q ?? ""} />
                  <input type="hidden" name="action" value={action ?? ""} />
                  <input
                    type="hidden"
                    name="entityType"
                    value={entityType ?? ""}
                  />
                  <input type="hidden" name="dateFrom" value={dateFrom ?? ""} />
                  <input type="hidden" name="dateTo" value={dateTo ?? ""} />
                  <ConfirmSubmit
                    variant="danger"
                    size="sm"
                    confirmLabel="Ya, hapus"
                    pendingText="Menghapus..."
                    title="Hapus audit hasil filter?"
                    message={`${result.total} audit log yang cocok dengan filter saat ini akan dihapus permanen.`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus hasil filter
                  </ConfirmSubmit>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>
        {result.rows.length === 0 ? (
          <EmptyState
            title="Belum ada audit log"
            description="Aksi kritis akan tercatat otomatis di sini."
            icon={<History className="h-8 w-8" />}
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableHead
                    label="Waktu"
                    column="createdAt"
                    currentSort={sort}
                    currentDir={dir}
                    basePath={BASE_PATH}
                    searchParams={params}
                  />
                  <SortableHead
                    label="Aktor"
                    column="actor"
                    currentSort={sort}
                    currentDir={dir}
                    basePath={BASE_PATH}
                    searchParams={params}
                  />
                  <SortableHead
                    label="Aksi"
                    column="action"
                    currentSort={sort}
                    currentDir={dir}
                    basePath={BASE_PATH}
                    searchParams={params}
                  />
                  <SortableHead
                    label="Entitas"
                    column="entityType"
                    currentSort={sort}
                    currentDir={dir}
                    basePath={BASE_PATH}
                    searchParams={params}
                  />
                  <TableHead>Payload</TableHead>
                  {canDelete ? (
                    <TableHead className="text-right">Aksi</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-xs text-slate-500">
                      {formatDateTimeId(log.createdAt)}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {log.actorName}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{log.action}</TableCell>
                    <TableCell className="text-xs">
                      {log.entityType}
                      {log.entityId ? (
                        <span className="block truncate font-mono text-[11px] text-slate-400">
                          {log.entityId}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="max-w-md">
                      <pre className="max-h-24 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-50 p-2 text-[11px] text-slate-600">
                        {log.payload ? JSON.stringify(log.payload, null, 2) : "-"}
                      </pre>
                    </TableCell>
                    {canDelete ? (
                      <TableCell className="text-right">
                        <form action={deleteAuditLogAction}>
                          <input type="hidden" name="id" value={log.id} />
                          <input type="hidden" name="returnTo" value={returnTo} />
                          <ConfirmSubmit
                            variant="ghost"
                            size="sm"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            confirmLabel="Ya, hapus"
                            pendingText="Menghapus..."
                            title="Hapus audit log ini?"
                            message="Audit log ini akan dihapus permanen. Tindakan penghapusan dicatat sebagai entri audit baru."
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </ConfirmSubmit>
                        </form>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              basePath={BASE_PATH}
              searchParams={params}
              page={result.page}
              perPage={result.perPage}
              total={result.total}
              totalPages={result.totalPages}
              from={result.from}
              to={result.to}
            />
          </>
        )}
      </div>
    </div>
  );
}
