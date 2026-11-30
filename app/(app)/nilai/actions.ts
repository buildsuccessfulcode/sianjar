"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createAssessment,
  createAssessmentCategory,
  deleteAssessmentCategory,
  deleteGradingScheme,
  finalizeClassSubjectGrades,
  lockClassSubjectGrades,
  saveGradeEntries,
  setAssessmentCategoryActive,
  softDeleteAssessment,
  unlockClassSubjectGrades,
  updateAssessment,
  updateAssessmentCategory,
  upsertGradingScheme,
} from "@/data-access/grading";
import { assertPermission } from "@/lib/dal";
import { errorMessage } from "@/lib/errors";
import { redirectWithFlash } from "@/lib/redirect";
import {
  assessmentCategorySchema,
  assessmentSchema,
  finalizeGradesSchema,
  gradeEntrySchema,
  gradingSchemeSchema,
  unlockGradesSchema,
} from "@/lib/validators/grading";
import type { ActionState } from "@/lib/validators/common";

const NILAI_PATH = "/nilai";
const KATEGORI_PATH = "/nilai/kategori";
const SKEMA_PATH = "/nilai/skema";

function scopePath(
  semesterId: string,
  classId: string,
  subjectId: string,
) {
  return `${NILAI_PATH}/${classId}/${subjectId}?semesterId=${semesterId}`;
}

function revalidateScope(
  semesterId: string,
  classId: string,
  subjectId: string,
) {
  revalidatePath(NILAI_PATH);
  revalidatePath(scopePath(semesterId, classId, subjectId));
  revalidatePath(SKEMA_PATH);
}

export async function saveAssessmentCategory(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  try {
    const user = await assertPermission("manage:assessment_categories");
    const parsed = assessmentCategorySchema.safeParse({
      id: id || undefined,
      name: formData.get("name"),
      defaultMode: formData.get("defaultMode"),
      sortOrder: formData.get("sortOrder"),
      isActive: formData.get("isActive"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Periksa kembali data kategori.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    if (id) await updateAssessmentCategory(parsed.data, user);
    else await createAssessmentCategory(parsed.data, user);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidatePath(KATEGORI_PATH);
  redirect(
    redirectWithFlash(
      formData,
      KATEGORI_PATH,
      "success",
      id ? "Kategori diperbarui." : "Kategori ditambahkan.",
    ),
  );
}

export async function setAssessmentCategoryStatus(formData: FormData) {
  const isActive = formData.get("isActive") === "true";
  try {
    const user = await assertPermission("manage:assessment_categories");
    await setAssessmentCategoryActive(
      String(formData.get("id")),
      isActive,
      user,
    );
  } catch (error) {
    redirect(
      redirectWithFlash(formData, KATEGORI_PATH, "error", errorMessage(error)),
    );
  }
  revalidatePath(KATEGORI_PATH);
  redirect(
    redirectWithFlash(
      formData,
      KATEGORI_PATH,
      "success",
      `Kategori ${isActive ? "diaktifkan" : "dinonaktifkan"}.`,
    ),
  );
}

export async function deleteAssessmentCategoryPermanently(
  formData: FormData,
) {
  try {
    const user = await assertPermission("manage:assessment_categories");
    await deleteAssessmentCategory(String(formData.get("id")), user);
  } catch (error) {
    redirect(
      redirectWithFlash(formData, KATEGORI_PATH, "error", errorMessage(error)),
    );
  }
  revalidatePath(KATEGORI_PATH);
  redirect(
    redirectWithFlash(
      formData,
      KATEGORI_PATH,
      "success",
      "Kategori dihapus permanen.",
    ),
  );
}

export async function deleteGradingSchemeAction(formData: FormData) {
  try {
    const user = await assertPermission("manage:grading_scheme");
    await deleteGradingScheme(
      String(formData.get("semesterId")),
      String(formData.get("subjectId")),
      user,
    );
  } catch (error) {
    redirect(
      redirectWithFlash(formData, SKEMA_PATH, "error", errorMessage(error)),
    );
  }
  revalidatePath(SKEMA_PATH);
  redirect(
    redirectWithFlash(
      formData,
      SKEMA_PATH,
      "success",
      "Skema nilai dihapus.",
    ),
  );
}

export async function saveGradingScheme(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await assertPermission("manage:grading_scheme");
    const parsed = gradingSchemeSchema.safeParse({
      semesterId: formData.get("semesterId"),
      subjectId: formData.get("subjectId"),
      attendanceWeight: formData.get("attendanceWeight"),
      formativeWeight: formData.get("formativeWeight"),
      summativeWeight: formData.get("summativeWeight"),
      attendancePolicy: formData.get("attendancePolicy"),
      kktp: formData.get("kktp"),
      rounding: formData.get("rounding"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message:
          parsed.error.issues[0]?.message ?? "Periksa kembali skema penilaian.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    await upsertGradingScheme(parsed.data, user);
    revalidatePath(NILAI_PATH);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidatePath(SKEMA_PATH);
  redirect(
    redirectWithFlash(
      formData,
      SKEMA_PATH,
      "success",
      "Skema penilaian disimpan.",
    ),
  );
}

export async function saveAssessment(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  try {
    const user = await assertPermission("manage:nilai_own");
    const parsed = assessmentSchema.safeParse({
      semesterId: formData.get("semesterId"),
      classId: formData.get("classId"),
      subjectId: formData.get("subjectId"),
      categoryId: formData.get("categoryId"),
      mode: formData.get("mode"),
      title: formData.get("title"),
      date: formData.get("date"),
      maxScore: formData.get("maxScore"),
      weight: formData.get("weight"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Periksa kembali data asesmen.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    if (id) await updateAssessment(id, parsed.data, user);
    else await createAssessment(parsed.data, user);

    revalidateScope(
      parsed.data.semesterId,
      parsed.data.classId,
      parsed.data.subjectId,
    );
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  const semesterId = String(formData.get("semesterId") ?? "");
  const classId = String(formData.get("classId") ?? "");
  const subjectId = String(formData.get("subjectId") ?? "");
  redirect(
    redirectWithFlash(
      formData,
      scopePath(semesterId, classId, subjectId),
      "success",
      id ? "Asesmen diperbarui." : "Asesmen ditambahkan.",
    ),
  );
}

export async function deleteAssessment(formData: FormData) {
  const semesterId = String(formData.get("semesterId") ?? "");
  const classId = String(formData.get("classId") ?? "");
  const subjectId = String(formData.get("subjectId") ?? "");
  try {
    const user = await assertPermission("manage:nilai_own");
    await softDeleteAssessment(String(formData.get("id")), user);
  } catch (error) {
    redirect(
      redirectWithFlash(
        formData,
        scopePath(semesterId, classId, subjectId),
        "error",
        errorMessage(error),
      ),
    );
  }
  revalidateScope(semesterId, classId, subjectId);
  redirect(
    redirectWithFlash(
      formData,
      scopePath(semesterId, classId, subjectId),
      "success",
      "Asesmen dihapus.",
    ),
  );
}

export async function saveGrades(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const assessmentId = String(formData.get("assessmentId") ?? "");
  const semesterId = String(formData.get("semesterId") ?? "");
  const classId = String(formData.get("classId") ?? "");
  const subjectId = String(formData.get("subjectId") ?? "");

  try {
    const user = await assertPermission("manage:nilai_own");
    const entries: {
      studentId: string;
      score: FormDataEntryValue | null;
      note: FormDataEntryValue | null;
    }[] = [];

    for (const [key, value] of formData.entries()) {
      if (!key.startsWith("score_")) continue;
      const studentId = key.slice("score_".length);
      entries.push({
        studentId,
        score: value,
        note: formData.get(`note_${studentId}`),
      });
    }

    if (entries.length === 0) {
      return { status: "error", message: "Tidak ada siswa untuk disimpan." };
    }

    const parsedEntries = [];
    for (const entry of entries) {
      const parsed = gradeEntrySchema.safeParse(entry);
      if (!parsed.success) {
        return {
          status: "error",
          message:
            parsed.error.issues[0]?.message ?? "Nilai siswa tidak valid.",
        };
      }
      parsedEntries.push(parsed.data);
    }

    await saveGradeEntries(assessmentId, parsedEntries, user);
    revalidatePath(`${NILAI_PATH}/asesmen/${assessmentId}`);
    revalidateScope(semesterId, classId, subjectId);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  return { status: "success", message: "Nilai asesmen disimpan." };
}

export async function finalizeGrades(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await assertPermission("finalize:nilai");
    const parsed = finalizeGradesSchema.safeParse({
      semesterId: formData.get("semesterId"),
      classId: formData.get("classId"),
      subjectId: formData.get("subjectId"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Data finalisasi tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    const total = await finalizeClassSubjectGrades(parsed.data, user);
    revalidateScope(
      parsed.data.semesterId,
      parsed.data.classId,
      parsed.data.subjectId,
    );
    return {
      status: "success",
      message: `${total} nilai siswa difinalisasi.`,
    };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}

export async function lockGrades(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await assertPermission("finalize:nilai");
    const parsed = finalizeGradesSchema.safeParse({
      semesterId: formData.get("semesterId"),
      classId: formData.get("classId"),
      subjectId: formData.get("subjectId"),
    });
    if (!parsed.success) {
      return { status: "error", message: "Data kunci nilai tidak valid." };
    }
    await lockClassSubjectGrades(parsed.data, user);
    revalidateScope(
      parsed.data.semesterId,
      parsed.data.classId,
      parsed.data.subjectId,
    );
    return { status: "success", message: "Nilai berhasil dikunci." };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}

export async function unlockGrades(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await assertPermission("finalize:nilai");
    const parsed = unlockGradesSchema.safeParse({
      semesterId: formData.get("semesterId"),
      classId: formData.get("classId"),
      subjectId: formData.get("subjectId"),
      reason: formData.get("reason"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Periksa kembali alasan unlock.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    await unlockClassSubjectGrades(parsed.data, user);
    revalidateScope(
      parsed.data.semesterId,
      parsed.data.classId,
      parsed.data.subjectId,
    );
    return { status: "success", message: "Kunci nilai dibuka kembali." };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}
