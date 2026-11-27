import { auth } from "@/lib/auth";
import type { CurrentUser } from "@/lib/dal";
import { getFinalGradesForExport } from "@/data-access/grading";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { buildFinalGradesWorkbook } from "@/lib/excel/final-grades";
import { hasPermission } from "@/lib/permissions";
import { classLabel } from "@/lib/utils";
import { uuidSchema } from "@/lib/validators/common";
import type { Role } from "@/db/schema/enums";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = {
  classId: string;
  subjectId: string;
};

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toUpperCase();
}

export async function GET(
  request: Request,
  ctx: { params: Promise<Params> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const roles = (session.user.roles ?? []) as Role[];
  if (!hasPermission(roles, "read:nilai_own")) {
    return new Response("Forbidden", { status: 403 });
  }

  const { classId, subjectId } = await ctx.params;
  const semesterId =
    new URL(request.url).searchParams.get("semesterId") ?? "";

  const parsed = uuidSchema.safeParse(semesterId);
  if (!parsed.success) {
    return new Response("Semester tidak valid.", { status: 400 });
  }

  const user: CurrentUser = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    roles,
  };

  try {
    const data = await getFinalGradesForExport(
      { semesterId: parsed.data, classId, subjectId },
      user,
    );

    if (data.rows.length === 0) {
      return new Response(
        "Nilai akhir belum difinalisasi. Unduhan tersedia setelah Waka Kurikulum atau Admin memfinalisasi nilai.",
        { status: 409 },
      );
    }

    const file = await buildFinalGradesWorkbook(data, {
      generatedAt: new Date(),
    });
    const filename = [
      "nilai-akhir",
      slugify(classLabel(data.context)),
      slugify(data.context.subjectCode || data.context.subjectName),
      data.context.semesterName.toLowerCase(),
    ]
      .filter(Boolean)
      .join("-");

    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
        "Content-Length": String(file.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return new Response("Forbidden", { status: 403 });
    }
    if (error instanceof NotFoundError) {
      return new Response("Kelas atau mapel tidak ditemukan.", { status: 404 });
    }
    throw error;
  }
}
