"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createCalendarEvent,
  deleteCalendarEvent,
  updateCalendarEvent,
} from "@/data-access/calendar";
import { assertPermission } from "@/lib/dal";
import { errorMessage, ValidationError } from "@/lib/errors";
import { redirectWithFlash } from "@/lib/redirect";
import {
  calendarEventSchema,
  quickHolidaySchema,
} from "@/lib/validators/calendar";
import type { ActionState } from "@/lib/validators/common";

const PATH = "/kalender-akademik";

function revalidate() {
  revalidatePath(PATH);
  revalidatePath("/dashboard");
  revalidatePath("/jurnal");
}

function parseCalendarEvent(formData: FormData) {
  return calendarEventSchema.safeParse({
    semesterId: formData.get("semesterId"),
    name: formData.get("name"),
    kind: formData.get("kind"),
    affectsJournal: formData.get("affectsJournal"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    note: formData.get("note"),
  });
}

export async function saveCalendarEvent(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = String(formData.get("id") ?? "");
  try {
    const user = await assertPermission("manage:kalender_akademik");
    const parsed = parseCalendarEvent(formData);
    if (!parsed.success) {
      return {
        status: "error",
        message: "Periksa kembali data kalender.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }
    if (id) await updateCalendarEvent(id, parsed.data, user.id);
    else await createCalendarEvent(parsed.data, user.id);
  } catch (error) {
    return { status: "error", message: errorMessage(error) };
  }

  revalidate();
  redirect(
    redirectWithFlash(
      formData,
      PATH,
      "success",
      id ? "Event kalender diperbarui." : "Event kalender ditambahkan.",
    ),
  );
}

export async function removeCalendarEvent(formData: FormData) {
  try {
    const user = await assertPermission("manage:kalender_akademik");
    await deleteCalendarEvent(String(formData.get("id")), user.id);
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  revalidate();
  redirect(
    redirectWithFlash(formData, PATH, "success", "Event kalender dihapus."),
  );
}

export async function markDateHoliday(formData: FormData) {
  try {
    const user = await assertPermission("manage:kalender_akademik");
    const parsed = quickHolidaySchema.safeParse({
      semesterId: formData.get("semesterId"),
      date: formData.get("date"),
      name: formData.get("name") ?? "Hari libur",
    });
    if (!parsed.success) {
      throw new ValidationError("Tanggal atau semester tidak valid.");
    }
    await createCalendarEvent(
      {
        semesterId: parsed.data.semesterId,
        startDate: parsed.data.date,
        endDate: parsed.data.date,
        name: parsed.data.name,
        kind: "HOLIDAY",
        affectsJournal: true,
        note: undefined,
      },
      user.id,
    );
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  revalidate();
  redirect(
    redirectWithFlash(
      formData,
      PATH,
      "success",
      "Tanggal berhasil ditandai sebagai hari libur.",
    ),
  );
}
