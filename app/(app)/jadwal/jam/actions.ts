"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  copyTimeSlotsFromDay,
  createDefaultTimeSlots,
  createTimeSlot,
  deleteTimeSlot,
  updateTimeSlot,
} from "@/data-access/time-slots";
import { copyScheduleData } from "@/data-access/schedules";
import { updateSemesterDays } from "@/data-access/semester-days";
import { assertPermission } from "@/lib/dal";
import { errorMessage, ValidationError } from "@/lib/errors";
import { resolveReturnTo } from "@/lib/redirect";
import { scheduleCopySchema, timeSlotSchema } from "@/lib/validators/schedule";
import type { ActionState } from "@/lib/validators/common";

const PATH = "/jadwal/jam";

function revalidate() {
  revalidatePath(PATH);
  revalidatePath("/jadwal");
}

function target(
  formData: FormData,
  semesterId: string,
  error?: string,
  success?: string,
  dayOfWeek?: number,
) {
  const url = new URL(resolveReturnTo(formData, PATH), "http://localhost");
  if (semesterId) url.searchParams.set("semesterId", semesterId);
  if (dayOfWeek) url.searchParams.set("day", String(dayOfWeek));
  url.searchParams.delete("error");
  url.searchParams.delete("success");
  if (error) url.searchParams.set("error", error);
  if (success) url.searchParams.set("success", success);
  return `${url.pathname}${url.search}`;
}

export async function saveTimeSlot(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const semesterId = String(formData.get("semesterId") ?? "");
  const dayOfWeek = Number(formData.get("dayOfWeek") ?? 0);
  const id = String(formData.get("id") ?? "");
  try {
    const user = await assertPermission("manage:jadwal");
    const parsed = timeSlotSchema.safeParse({
      semesterId,
      dayOfWeek: formData.get("dayOfWeek"),
      label: formData.get("label"),
      kind: formData.get("kind"),
      periodNumber: formData.get("periodNumber"),
      startTime: formData.get("startTime"),
      endTime: formData.get("endTime"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message: "Periksa kembali data jam.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    if (id) await updateTimeSlot(id, parsed.data, user.id);
    else await createTimeSlot(parsed.data, user.id);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidate();
  redirect(
    target(
      formData,
      semesterId,
      undefined,
      id ? "Jam berhasil diperbarui." : "Jam berhasil ditambahkan.",
      dayOfWeek,
    ),
  );
}

export async function removeTimeSlot(formData: FormData) {
  const semesterId = String(formData.get("semesterId") ?? "");
  const dayOfWeek = Number(formData.get("dayOfWeek") ?? 0);
  try {
    const user = await assertPermission("manage:jadwal");
    await deleteTimeSlot(String(formData.get("id")), user.id);
  } catch (error) {
    redirect(target(formData, semesterId, errorMessage(error), undefined, dayOfWeek));
  }
  revalidate();
  redirect(target(formData, semesterId, undefined, "Jam dihapus.", dayOfWeek));
}

export async function seedDefaultTimeSlots(formData: FormData) {
  const semesterId = String(formData.get("semesterId") ?? "");
  const dayOfWeek = Number(formData.get("dayOfWeek") ?? 0);
  try {
    const user = await assertPermission("manage:jadwal");
    await createDefaultTimeSlots(semesterId, dayOfWeek, user.id);
  } catch (error) {
    redirect(target(formData, semesterId, errorMessage(error), undefined, dayOfWeek));
  }
  revalidate();
  redirect(
    target(
      formData,
      semesterId,
      undefined,
      "Contoh susunan jam berhasil dibuat.",
      dayOfWeek,
    ),
  );
}

export async function copyTimeSlotsFromDayAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const semesterId = String(formData.get("semesterId") ?? "");
  const dayOfWeek = Number(formData.get("dayOfWeek") ?? 0);
  const sourceDay = Number(formData.get("sourceDay") ?? 0);
  try {
    const user = await assertPermission("manage:jadwal");
    if (!sourceDay) throw new ValidationError("Pilih hari sumber.");
    await copyTimeSlotsFromDay(semesterId, sourceDay, dayOfWeek, user.id);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }
  revalidate();
  redirect(
    target(
      formData,
      semesterId,
      undefined,
      "Susunan jam berhasil disalin.",
      dayOfWeek,
    ),
  );
}

export async function copyTimeSlotsFromSemesterAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const targetSemesterId = String(formData.get("targetSemesterId") ?? "");
  try {
    const user = await assertPermission("manage:jadwal");
    const parsed = scheduleCopySchema.safeParse({
      sourceSemesterId: formData.get("sourceSemesterId"),
      targetSemesterId,
      copyTimeSlots: formData.get("copyTimeSlots"),
      copySchedules: formData.get("copySchedules"),
    });
    if (!parsed.success) {
      return {
        status: "error",
        message:
          parsed.error.issues[0]?.message ??
          "Periksa kembali pilihan semester sumber.",
      };
    }
    const result = await copyScheduleData(
      { ...parsed.data, copyTimeSlots: true, copySchedules: false },
      user.id,
    );
    if (result.timeSlotsCopied === 0) {
      const notes = result.notes.slice(0, 3).join(" ");
      return {
        status: "error",
        message: `Tidak ada jam yang disalin.${notes ? ` ${notes}` : ""}`,
      };
    }
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidate();
  revalidatePath(PATH);
  redirect(
    target(
      formData,
      targetSemesterId,
      undefined,
      "Susunan jam dari semester sumber berhasil disalin.",
    ),
  );
}

export async function saveSemesterDays(formData: FormData) {
  const semesterId = String(formData.get("semesterId") ?? "");
  const days = formData
    .getAll("days")
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value));
  try {
    const user = await assertPermission("manage:jadwal");
    if (days.length === 0) {
      throw new ValidationError("Pilih minimal satu hari aktif.");
    }
    await updateSemesterDays(semesterId, days, user.id);
  } catch (error) {
    redirect(target(formData, semesterId, errorMessage(error)));
  }
  revalidate();
  redirect(target(formData, semesterId, undefined, "Hari aktif diperbarui."));
}
