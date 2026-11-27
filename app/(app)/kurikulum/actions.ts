"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createClassSubject,
  createClassSubjects,
  deleteClassSubject,
  setTeachingAssignments,
  updateClassSubject,
} from "@/data-access/curriculum";
import { assertPermission } from "@/lib/dal";
import { errorMessage } from "@/lib/errors";
import { redirectWithFlash } from "@/lib/redirect";
import {
  classSubjectSchema,
  classSubjectsBulkSchema,
  teachingAssignmentsSchema,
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
      const weeklyPeriods = Number(formData.get("weeklyPeriods"));
      const parsed = classSubjectSchema.safeParse({
        classId: formData.get("classId"),
        subjectId: formData.get("subjectId"),
        weeklyPeriods,
      });
      if (!parsed.success) {
        return {
          status: "error",
          message: "Periksa kembali JP mapel.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        };
      }
      await updateClassSubject(id, parsed.data.weeklyPeriods, user.id);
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
    const entries: { subjectId: string; weeklyPeriods: FormDataEntryValue }[] =
      [];
    for (const [key, value] of formData.entries()) {
      if (!key.startsWith("subject_")) continue;
      entries.push({ subjectId: key.slice("subject_".length), weeklyPeriods: value });
    }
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

export async function saveTeachingAssignments(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const classSubjectId = String(formData.get("classSubjectId") ?? "");
  try {
    const user = await assertPermission("manage:kurikulum");
    const assignments: { teacherId: string; weeklyPeriods: number }[] = [];
    for (const [key, value] of formData.entries()) {
      if (!key.startsWith("teacher_")) continue;
      const periodValue = Number(value);
      if (!Number.isFinite(periodValue) || periodValue <= 0) continue;
      assignments.push({
        teacherId: key.slice("teacher_".length),
        weeklyPeriods: periodValue,
      });
    }
    const parsed = teachingAssignmentsSchema.safeParse({
      classSubjectId,
      assignments,
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Periksa kembali pembagian JP guru.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    await setTeachingAssignments(parsed.data, user.id);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidate();
  redirect(
    redirectWithFlash(
      formData,
      PATH,
      "success",
      "Pembagian JP guru disimpan.",
    ),
  );
}
