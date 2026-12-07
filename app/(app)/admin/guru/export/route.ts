import { auth } from "@/lib/auth";
import {
  listSubjects,
  listTeacherSubjectsByTeacherIds,
  listTeachersForExport,
  type StatusFilter,
} from "@/data-access/master";
import type { Role } from "@/db/schema/enums";
import { buildTeachersWorkbook } from "@/lib/excel/master";
import { resolveDirection, resolveSort } from "@/lib/pagination";
import { hasPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const sortOptions = ["name", "email", "nip", "isActive"] as const;

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const roles = (session.user.roles ?? []) as Role[];
  if (!hasPermission(roles, "manage:master_data")) {
    return new Response("Forbidden", { status: 403 });
  }

  const params = new URL(request.url).searchParams;

  const q = params.get("q")?.trim() || undefined;
  const statusParam = params.get("status");
  const status: StatusFilter | undefined =
    statusParam === "active" || statusParam === "inactive"
      ? statusParam
      : undefined;
  const subjectId = params.get("subject")?.trim() || undefined;
  const sort = resolveSort(params.get("sort") ?? undefined, sortOptions, "name");
  const dir = resolveDirection(params.get("dir") ?? undefined, "asc");

  const [rows, subjects] = await Promise.all([
    listTeachersForExport({ q, status, subjectId, sort, dir }),
    listSubjects(),
  ]);

  const mappings = await listTeacherSubjectsByTeacherIds(
    rows.map((teacher) => teacher.id),
  );
  const subjectsByTeacher = new Map<string, string[]>();
  for (const mapping of mappings) {
    const list = subjectsByTeacher.get(mapping.teacherId) ?? [];
    list.push(mapping.subjectCode);
    subjectsByTeacher.set(mapping.teacherId, list);
  }

  const selectedSubject = subjects.find((subject) => subject.id === subjectId);

  const file = await buildTeachersWorkbook(
    rows.map((row) => ({
      name: row.name,
      email: row.email,
      nip: row.nip,
      subjectCodes: subjectsByTeacher.get(row.id) ?? [],
      isActive: row.isActive,
    })),
    {
      generatedAt: new Date(),
      filters: [
        {
          label: "Status Akun",
          value: status === "active" ? "Aktif" : status === "inactive" ? "Nonaktif" : "",
        },
        {
          label: "Mapel",
          value: selectedSubject
            ? `${selectedSubject.code} — ${selectedSubject.name}`
            : "",
        },
        { label: "Pencarian", value: q ? `"${q}"` : "" },
      ],
    },
  );

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="data-guru.xlsx"',
      "Content-Length": String(file.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
