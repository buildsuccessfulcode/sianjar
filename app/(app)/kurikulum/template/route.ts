import { listClasses, listSubjects } from "@/data-access/master";
import type { Role } from "@/db/schema/enums";
import { auth } from "@/lib/auth";
import { buildCurriculumImportTemplate } from "@/lib/excel/curriculum";
import { hasPermission } from "@/lib/permissions";
import { classLabel } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const roles = (session.user.roles ?? []) as Role[];
  if (!hasPermission(roles, "manage:kurikulum")) {
    return new Response("Forbidden", { status: 403 });
  }

  const yearId = new URL(request.url).searchParams.get("year")?.trim();
  const [classes, subjects] = await Promise.all([
    yearId ? listClasses(yearId) : Promise.resolve([]),
    listSubjects(),
  ]);

  const file = await buildCurriculumImportTemplate({
    classes: classes
      .filter((row) => row.isActive)
      .map((row) => ({ label: classLabel(row) })),
    subjects: subjects
      .filter((row) => row.isActive)
      .map((row) => ({ code: row.code, name: row.name })),
  });

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="template-import-kurikulum.xlsx"',
      "Content-Length": String(file.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
