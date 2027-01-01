"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createClassSubject,
  createClassSubjects,
  deleteClassSubject,
  importClassSubjects,
  updateClassSubject,
} from "@/data-access/curriculum";
import { listClasses, listSubjects } from "@/data-access/master";
import {
  createSessionPatternGroup,
  deleteSessionPatternGroup,
  updateSessionPatternGroup,
} from "@/data-access/session-patterns";
import { assertPermission } from "@/lib/dal";
import { errorMessage, ValidationError } from "@/lib/errors";
import {
  MAX_CURRICULUM_IMPORT_FILE_SIZE,
  normalizeClassLabel,
  normalizeSubjectCode,
  parseCurriculumWorkbook,
} from "@/lib/excel/curriculum";
import { redirectWithFlash } from "@/lib/redirect";
import { classLabel } from "@/lib/utils";
import {
  classSubjectSchema,
  classSubjectsBulkSchema,
  classSubjectUpdateSchema,
  sessionPatternGroupSchema,
} from "@/lib/validators/curriculum";
import type { ActionState } from "@/lib/validators/common";

const PATH = "/kurikulum";

function revalidate() {
  revalidatePath(PATH);
  revalidatePath("/jadwal/generate");
  revalidatePath("/jadwal");
}

export async function saveClassSubject(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  try {
    const user = await assertPermission("manage:kurikulum");
    if (id) {
      const sessionByTeacher = new Map<string, FormDataEntryValue>();
      for (const [key, value] of formData.entries()) {
        if (key.startsWith("teacher_") && key.endsWith("_sessions")) {
          sessionByTeacher.set(
            key.slice("teacher_".length, -"_sessions".length),
            value,
          );
        }
      }
      const assignments: {
        teacherId: string;
        weeklyPeriods: number;
        sessionSizes: FormDataEntryValue | null;
      }[] = [];
      for (const [key, value] of formData.entries()) {
        if (!key.startsWith("teacher_") || key.endsWith("_sessions")) continue;
        const teacherId = key.slice("teacher_".length);
        const periodValue = Number(value);
        if (!Number.isFinite(periodValue) || periodValue <= 0) continue;
        assignments.push({
          teacherId,
          weeklyPeriods: periodValue,
          sessionSizes: sessionByTeacher.get(teacherId) ?? null,
        });
      }
      const parsed = classSubjectUpdateSchema.safeParse({
        classSubjectId: id,
        weeklyPeriods: Number(formData.get("weeklyPeriods")),
        assignments,
      });
      if (!parsed.success) {
        return {
          status: "error",
          message: "Periksa kembali JP mapel dan pembagian guru.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        };
      }
      await updateClassSubject(parsed.data, user.id);
    } else {
      const parsed = classSubjectSchema.safeParse({
        classId: formData.get("classId"),
        subjectId: formData.get("subjectId"),
        weeklyPeriods: formData.get("weeklyPeriods"),
      });
      if (!parsed.success) {
        return {
          status: "error",
          message: "Periksa kembali data mapel kelas.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        };
      }
      await createClassSubject(parsed.data, user.id);
    }
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidate();
  redirect(
    redirectWithFlash(
      formData,
      PATH,
      "success",
      id ? "JP mapel diperbarui." : "Mapel kelas ditambahkan.",
    ),
  );
}

export async function saveClassSubjectsBulk(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let result: Awaited<ReturnType<typeof createClassSubjects>>;
  try {
    const user = await assertPermission("manage:kurikulum");
    const weeklyBySubject = new Map<string, FormDataEntryValue>();
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("subject_")) {
        weeklyBySubject.set(key.slice("subject_".length), value);
      }
    }
    const entries = [...weeklyBySubject.entries()].map(
      ([subjectId, weeklyPeriods]) => ({
        subjectId,
        weeklyPeriods,
      }),
    );
    const parsed = classSubjectsBulkSchema.safeParse({
      classId: formData.get("classId"),
      entries,
    });
    if (!parsed.success) {
      return {
        status: "error",
        message:
          parsed.error.issues[0]?.message ?? "Periksa kembali data mapel kelas.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    result = await createClassSubjects(parsed.data, user.id);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidate();
  const parts = [
    result.created > 0 ? `${result.created} mapel ditambahkan` : undefined,
    result.skipped > 0
      ? `${result.skipped} mapel sudah ada sebelumnya`
      : undefined,
  ].filter(Boolean);
  return {
    status: "success",
    message: `${parts.join(", ") || "Tidak ada perubahan"}.`,
  };
}

function formatRowErrors(
  errors: { rowNumber: number; message: string }[],
) {
  const details = errors
    .slice(0, 5)
    .map((row) => `baris ${row.rowNumber}: ${row.message}`)
    .join("; ");
  const rest =
    errors.length > 5 ? `; +${errors.length - 5} baris lainnya` : "";
  return `${details}${rest}`;
}

export async function importCurriculum(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await assertPermission("manage:kurikulum");
    const academicYearId = String(
      formData.get("academicYearId") ?? "",
    ).trim();
    if (!academicYearId) {
      return {
        status: "error",
        message: "Pilih tahun ajaran terlebih dahulu.",
      };
    }

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return {
        status: "error",
        message: "Pilih file Excel terlebih dahulu.",
      };
    }
    if (!/\.xlsx$/i.test(file.name)) {
      return {
        status: "error",
        message: "Gunakan file .xlsx sesuai template import kurikulum.",
      };
    }
    if (file.size > MAX_CURRICULUM_IMPORT_FILE_SIZE) {
      return { status: "error", message: "Ukuran file maksimal 5 MB." };
    }

    const [classes, subjects] = await Promise.all([
      listClasses(academicYearId),
      listSubjects(),
    ]);
    const activeClasses = classes.filter((row) => row.isActive);
    if (activeClasses.length === 0) {
      return {
        status: "error",
        message: "Belum ada kelas aktif pada tahun ajaran tersebut.",
      };
    }

    const parsed = await parseCurriculumWorkbook(
      Buffer.from(await file.arrayBuffer()),
    );
    if (parsed.errors.length > 0) {
      return {
        status: "error",
        message: `Import dibatalkan, ${parsed.errors.length} baris bermasalah (${formatRowErrors(parsed.errors)}).`,
      };
    }
    if (parsed.rows.length === 0) {
      return {
        status: "error",
        message:
          "Tidak ada data kurikulum pada file. Isi sheet Kurikulum mulai baris 2.",
      };
    }

    const classByLabel = new Map(
      activeClasses.map((row) => [
        normalizeClassLabel(classLabel(row)),
        row,
      ]),
    );
    const subjectByCode = new Map(
      subjects
        .filter((row) => row.isActive)
        .map((row) => [normalizeSubjectCode(row.code), row]),
    );

    const entries: {
      classId: string;
      subjectId: string;
      weeklyPeriods: number;
    }[] = [];
    const resolveErrors: { rowNumber: number; message: string }[] = [];
    for (const row of parsed.rows) {
      const classRow = classByLabel.get(
        normalizeClassLabel(row.classLabel),
      );
      const subjectRow = subjectByCode.get(
        normalizeSubjectCode(row.subjectCode),
      );
      if (!classRow) {
        resolveErrors.push({
          rowNumber: row.rowNumber,
          message: `kelas "${row.classLabel}" tidak ditemukan pada tahun ajaran ini`,
        });
        continue;
      }
      if (!subjectRow) {
        resolveErrors.push({
          rowNumber: row.rowNumber,
          message: `kode mapel "${row.subjectCode}" tidak ditemukan`,
        });
        continue;
      }
      entries.push({
        classId: classRow.id,
        subjectId: subjectRow.id,
        weeklyPeriods: row.weeklyPeriods,
      });
    }

    if (resolveErrors.length > 0) {
      return {
        status: "error",
        message: `Import dibatalkan, ${resolveErrors.length} baris tidak cocok (${formatRowErrors(resolveErrors)}).`,
      };
    }

    const result = await importClassSubjects(
      { academicYearId, entries },
      user.id,
    );
    revalidate();
    return {
      status: "success",
      message: `Import kurikulum selesai: ${result.created} ditambahkan, ${result.updated} diperbarui, ${result.unchanged} tetap (${result.classCount} kelas, ${result.totalEntries} baris).`,
    };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}

export async function removeClassSubject(formData: FormData) {
  try {
    const user = await assertPermission("manage:kurikulum");
    await deleteClassSubject(String(formData.get("id")), user.id);
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  revalidate();
  redirect(redirectWithFlash(formData, PATH, "success", "Mapel kelas dihapus."));
}

export async function saveSessionPattern(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const mode = String(formData.get("mode") ?? "create");
  try {
    const user = await assertPermission("manage:kurikulum");
    const parsed = sessionPatternGroupSchema.safeParse({
      weeklyPeriods: formData.get("weeklyPeriods"),
      patterns: formData.get("patterns"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message:
          parsed.error.issues[0]?.message ?? "Periksa kembali pola sesi.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    if (mode === "edit") {
      await updateSessionPatternGroup(parsed.data, user.id);
    } else {
      await createSessionPatternGroup(parsed.data, user.id);
    }
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidate();
  return {
    status: "success",
    message:
      mode === "edit"
        ? "Pola sesi JP diperbarui."
        : "Pola sesi JP ditambahkan.",
  };
}

export async function removeSessionPattern(formData: FormData) {
  const weeklyPeriods = Number(formData.get("weeklyPeriods"));
  try {
    const user = await assertPermission("manage:kurikulum");
    if (
      !Number.isInteger(weeklyPeriods) ||
      weeklyPeriods < 1 ||
      weeklyPeriods > 40
    ) {
      throw new ValidationError("JP pola sesi tidak valid.");
    }
    await deleteSessionPatternGroup(weeklyPeriods, user.id);
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  revalidate();
  redirect(
    redirectWithFlash(formData, PATH, "success", "Pola sesi JP dihapus."),
  );
}
