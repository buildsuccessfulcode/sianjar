import { auth } from "@/lib/auth";
import type { CurrentUser } from "@/lib/dal";
import { getClassFinalGradesMatrix } from "@/data-access/grading";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { buildClassFinalGradesWorkbook } from "@/lib/excel/final-grades-matrix";
import { hasPermission } from "@/lib/permissions";
import { classLabel } from "@/lib/utils";
import { uuidSchema } from "@/lib/validators/common";
import type { Role } from "@/db/schema/enums";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toUpperCase();
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const roles = (session.user.roles ?? []) as Role[];
  if (!hasPermission(roles, "read:rapor")) {
    return new Response("Forbidden", { status: 403 });
  }

  const searchParams = new URL(request.url).searchParams;
  const semesterId = searchParams.get("semesterId") ?? "";
  const classId = searchParams.get("classId") ?? "";

  if (!uuidSchema.safeParse(semesterId).success || !uuidSchema.safeParse(classId).success) {
    return new Response("Semester atau kelas tidak valid.", { status: 400 });
  }

  const user: CurrentUser = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    roles,
  };

  try {
    const matrix = await getClassFinalGradesMatrix(
      { semesterId, classId },
      user,
    );

    if (matrix.students.length === 0 || matrix.subjects.length === 0) {
      return new Response(
        "Belum ada siswa aktif atau mapel pada kelas ini untuk direkap.",
        { status: 409 },
      );
    }

    const file = await buildClassFinalGradesWorkbook(matrix, {
      generatedAt: new Date(),
    });
    const filename = [
      "rekap-nilai",
      slugify(classLabel(matrix.context)),
      matrix.context.semesterName.toLowerCase(),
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
      return new Response("Kelas atau semester tidak ditemukan.", {
        status: 404,
      });
    }
    throw error;
  }
}
