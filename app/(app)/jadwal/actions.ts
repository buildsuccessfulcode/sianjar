"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { saveScheduleBatch } from "@/data-access/schedule-editor";
import {
  clearSemesterSchedules,
  copyScheduleData,
  createSchedule,
  deleteSchedule,
  updateSchedule,
} from "@/data-access/schedules";
import { assertPermission } from "@/lib/dal";
import { errorMessage, ValidationError } from "@/lib/errors";
import { redirectWithFlash, resolveReturnTo } from "@/lib/redirect";
import {
  scheduleBatchSchema,
  scheduleCopySchema,
  scheduleSchema,
} from "@/lib/validators/schedule";
import { uuidSchema, type ActionState } from "@/lib/validators/common";

const PATH = "/jadwal";

function revalidate() {
  revalidatePath(PATH);
  revalidatePath("/dashboard");
}

export async function saveSchedule(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  try {
    const user = await assertPermission("manage:jadwal");
    const parsed = scheduleSchema.safeParse({
      semesterId: formData.get("semesterId"),
      teacherId: formData.get("teacherId"),
      subjectId: formData.get("subjectId"),
      classId: formData.get("classId"),
      dayOfWeek: formData.get("dayOfWeek"),
      periodStart: formData.get("periodStart"),
      periodEnd: formData.get("periodEnd"),
      room: formData.get("room"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Periksa kembali input jadwal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    if (id) await updateSchedule(id, parsed.data, user.id);
    else await createSchedule(parsed.data, user.id);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidate();
  redirect(
    redirectWithFlash(
      formData,
      PATH,
      "success",
      id ? "Jadwal berhasil diperbarui." : "Jadwal berhasil ditambahkan.",
    ),
  );
}

export type SaveScheduleBatchResult =
  | {
      status: "success";
      message: string;
      idMap: Record<string, string>;
      created: number;
      updated: number;
      deleted: number;
    }
  | { status: "error"; message: string };

export async function saveScheduleBatchAction(
  rawInput: unknown,
): Promise<SaveScheduleBatchResult> {
  try {
    const user = await assertPermission("manage:jadwal");
    const parsed = scheduleBatchSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        status: "error",
        message:
          parsed.error.issues[0]?.message ?? "Perubahan jadwal tidak valid.",
      };
    }
    const result = await saveScheduleBatch(parsed.data, user.id);
    revalidate();
    revalidatePath("/jadwal/generate");
    const parts = [
      result.created > 0 ? `${result.created} ditambahkan` : undefined,
      result.updated > 0 ? `${result.updated} diperbarui` : undefined,
      result.deleted > 0 ? `${result.deleted} dihapus` : undefined,
    ].filter((part): part is string => Boolean(part));
    return {
      status: "success",
      message: `Perubahan jadwal disimpan: ${parts.join(", ") || "tidak ada perubahan"}.`,
      idMap: result.idMap,
      created: result.created,
      updated: result.updated,
      deleted: result.deleted,
    };
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
}

export async function copyScheduleDataAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let result: Awaited<ReturnType<typeof copyScheduleData>>;
  try {
    const user = await assertPermission("manage:jadwal");
    const parsed = scheduleCopySchema.safeParse({
      sourceSemesterId: formData.get("sourceSemesterId"),
      targetSemesterId: formData.get("targetSemesterId"),
      copyTimeSlots: formData.get("copyTimeSlots"),
      copySchedules: formData.get("copySchedules"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message:
          parsed.error.issues[0]?.message ??
          "Periksa kembali pilihan penyalinan jadwal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    result = await copyScheduleData(parsed.data, user.id);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidate();
  revalidatePath("/jadwal/jam");

  const notes = result.notes.slice(0, 3).join(" ");
  if (result.timeSlotsCopied === 0 && result.schedulesCopied === 0) {
    return {
      status: "error",
      message: `Tidak ada data yang disalin.${notes ? ` ${notes}` : ""}`,
    };
  }

  const parts = [
    result.timeSlotsCopied > 0
      ? `${result.timeSlotsCopied} susunan jam disalin`
      : undefined,
    result.schedulesCopied > 0
      ? `${result.schedulesCopied} jadwal disalin`
      : undefined,
    result.schedulesSkipped > 0
      ? `${result.schedulesSkipped} jadwal dilewati`
      : undefined,
  ].filter((part): part is string => Boolean(part));

  return {
    status: "success",
    message: `${parts.join(", ")}.${notes ? ` ${notes}` : ""}`,
  };
}

export async function clearSemesterSchedulesAction(formData: FormData) {
  const semesterId = String(formData.get("semesterId") ?? "");
  const fallback = semesterId
    ? `/jadwal?semesterId=${semesterId}`
    : "/jadwal";
  let deleted = 0;
  try {
    const user = await assertPermission("manage:jadwal");
    const parsed = uuidSchema.safeParse(semesterId);
    if (!parsed.success) {
      throw new ValidationError("Semester tidak valid.");
    }
    const result = await clearSemesterSchedules(parsed.data, user.id);
    deleted = result.deleted;
  } catch (error) {
    redirect(
      redirectWithFlash(
        formData,
        resolveReturnTo(formData, fallback),
        "error",
        errorMessage(error),
      ),
    );
  }
  revalidate();
  revalidatePath("/jadwal/generate");
  redirect(
    redirectWithFlash(
      formData,
      resolveReturnTo(formData, fallback),
      "success",
      deleted > 0
        ? `${deleted} jadwal semester dihapus. Anda dapat generate ulang jadwal.`
        : "Tidak ada jadwal aktif yang perlu dihapus.",
    ),
  );
}

export async function removeSchedule(formData: FormData) {
  try {
    const user = await assertPermission("manage:jadwal");
    await deleteSchedule(String(formData.get("id")), user.id);
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  revalidate();
  redirect(redirectWithFlash(formData, PATH, "success", "Jadwal dihapus."));
}
