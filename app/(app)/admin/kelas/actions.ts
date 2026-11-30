"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createClass,
  deleteClass as deleteClassRecord,
  setClassActive,
  updateClass,
} from "@/data-access/master";
import { assertPermission } from "@/lib/dal";
import { errorMessage } from "@/lib/errors";
import { redirectWithFlash } from "@/lib/redirect";
import { classSchema } from "@/lib/validators/master";
import type { ActionState } from "@/lib/validators/common";

const PATH = "/admin/kelas";

export async function saveClass(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  try {
    await assertPermission("manage:master_data");
    const parsed = classSchema.safeParse({
      academicYearId: formData.get("academicYearId"),
      departmentId: formData.get("departmentId"),
      gradeLevel: formData.get("gradeLevel"),
      section: String(formData.get("section") ?? ""),
      homeroomTeacherId: formData.get("homeroomTeacherId"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Periksa kembali input kelas.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    if (id) await updateClass(id, parsed.data);
    else await createClass(parsed.data);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidatePath(PATH);
  revalidatePath("/jadwal");
  revalidatePath("/admin/enrollment");
  redirect(
    redirectWithFlash(
      formData,
      PATH,
      "success",
      id ? "Kelas berhasil diperbarui." : "Kelas berhasil ditambahkan.",
    ),
  );
}

export async function setClassStatus(formData: FormData) {
  const isActive = formData.get("isActive") === "true";
  try {
    const user = await assertPermission("manage:master_data");
    await setClassActive(String(formData.get("id")), isActive, user.id);
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  revalidatePath(PATH);
  revalidatePath("/jadwal");
  revalidatePath("/admin/enrollment");
  redirect(
    redirectWithFlash(
      formData,
      PATH,
      "success",
      `Kelas ${isActive ? "diaktifkan" : "dinonaktifkan"}.`,
    ),
  );
}

export async function deleteClass(formData: FormData) {
  try {
    const user = await assertPermission("manage:master_data");
    await deleteClassRecord(String(formData.get("id")), user.id);
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  revalidatePath(PATH);
  revalidatePath("/jadwal");
  revalidatePath("/admin/enrollment");
  redirect(
    redirectWithFlash(formData, PATH, "success", "Kelas dihapus permanen."),
  );
}
