"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createSubject,
  deleteSubject as deleteSubjectRecord,
  setSubjectActive,
  updateSubject,
} from "@/data-access/master";
import { assertPermission } from "@/lib/dal";
import { errorMessage } from "@/lib/errors";
import { redirectWithFlash } from "@/lib/redirect";
import { subjectSchema } from "@/lib/validators/master";
import type { ActionState } from "@/lib/validators/common";

const PATH = "/admin/mapel";

export async function saveSubject(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  try {
    await assertPermission("manage:master_data");
    const parsed = subjectSchema.safeParse({
      code: formData.get("code"),
      name: formData.get("name"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Periksa kembali input mapel.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    if (id) await updateSubject(id, parsed.data);
    else await createSubject(parsed.data);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidatePath(PATH);
  revalidatePath("/guru-mapel");
  redirect(
    redirectWithFlash(
      formData,
      PATH,
      "success",
      id ? "Mapel berhasil diperbarui." : "Mapel berhasil ditambahkan.",
    ),
  );
}

export async function setSubjectStatus(formData: FormData) {
  const isActive = formData.get("isActive") === "true";
  try {
    const user = await assertPermission("manage:master_data");
    await setSubjectActive(String(formData.get("id")), isActive, user.id);
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  revalidatePath(PATH);
  revalidatePath("/guru-mapel");
  revalidatePath("/kurikulum");
  redirect(
    redirectWithFlash(
      formData,
      PATH,
      "success",
      `Mapel ${isActive ? "diaktifkan" : "dinonaktifkan"}.`,
    ),
  );
}

export async function deleteSubject(formData: FormData) {
  try {
    const user = await assertPermission("manage:master_data");
    await deleteSubjectRecord(String(formData.get("id")), user.id);
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  revalidatePath(PATH);
  revalidatePath("/guru-mapel");
  revalidatePath("/kurikulum");
  redirect(
    redirectWithFlash(formData, PATH, "success", "Mapel dihapus permanen."),
  );
}
