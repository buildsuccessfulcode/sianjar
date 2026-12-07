import { auth } from "@/lib/auth";
import {
  getActiveAcademicYear,
  listAcademicYears,
  listClasses,
  listStudentsForExport,
  type StatusFilter,
} from "@/data-access/master";
import {
  ENROLLMENT_STATUS_LABELS,
  type EnrollmentStatus,
  type Role,
} from "@/db/schema/enums";
import { buildStudentsWorkbook } from "@/lib/excel/master";
import { resolveDirection, resolveSort } from "@/lib/pagination";
import { hasPermission } from "@/lib/permissions";
import { classLabel } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const sortOptions = ["name", "nisn", "class", "gender", "isActive"] as const;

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
  const selectedYearId = params.get("year")?.trim() || undefined;
  const classId = params.get("classId")?.trim() || undefined;
  const genderParam = params.get("gender");
  const gender: "L" | "P" | undefined =
    genderParam === "L" || genderParam === "P" ? genderParam : undefined;
  const statusParam = params.get("status");
  const status: StatusFilter | undefined =
    statusParam === "active" || statusParam === "inactive"
      ? statusParam
      : undefined;
  const enrollmentParam = params.get("enrollmentStatus");
  const enrollmentStatus =
    enrollmentParam && enrollmentParam in ENROLLMENT_STATUS_LABELS
      ? (enrollmentParam as EnrollmentStatus)
      : undefined;
  const sort = resolveSort(params.get("sort") ?? undefined, sortOptions, "name");
  const dir = resolveDirection(params.get("dir") ?? undefined, "asc");

  const [years, activeYear] = await Promise.all([
    listAcademicYears(),
    getActiveAcademicYear(),
  ]);
  const effectiveYearId = selectedYearId ?? activeYear?.id ?? null;

  const classes =
    classId && classId !== "none" && effectiveYearId
      ? await listClasses(effectiveYearId)
      : [];
  const selectedClass = classes.find((row) => row.id === classId);

  const rows = await listStudentsForExport({
    academicYearId: effectiveYearId,
    q,
    gender,
    status,
    classId,
    enrollmentStatus,
    sort,
    dir,
  });

  const yearName = effectiveYearId
    ? (years.find((year) => year.id === effectiveYearId)?.name ??
      effectiveYearId)
    : "";

  const file = await buildStudentsWorkbook(
    rows.map((row) => ({
      nisn: row.nisn,
      name: row.name,
      gender: row.gender,
      birthDate: row.birthDate,
      className: row.className,
      enrollmentStatus: row.enrollmentStatus as EnrollmentStatus | null,
      isActive: row.isActive,
    })),
    {
      generatedAt: new Date(),
      filters: [
        { label: "Tahun Ajaran", value: yearName },
        {
          label: "Kelas",
          value:
            classId === "none"
              ? "Belum ada kelas"
              : selectedClass
                ? classLabel(selectedClass)
                : "",
        },
        {
          label: "Jenis Kelamin",
          value: gender === "L" ? "Laki-laki" : gender === "P" ? "Perempuan" : "",
        },
        {
          label: "Status Siswa",
          value: status === "active" ? "Aktif" : status === "inactive" ? "Nonaktif" : "",
        },
        {
          label: "Status Enrollment",
          value: enrollmentStatus
            ? ENROLLMENT_STATUS_LABELS[enrollmentStatus]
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
      "Content-Disposition": 'attachment; filename="data-siswa.xlsx"',
      "Content-Length": String(file.byteLength),
      "Cache-Control": "no-store",
    },
  });
}
