"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  cancelScheduleRun,
  commitScheduleRun,
  createScheduleRun,
  deleteScheduleRun,
  recordScheduleGenerationFailure,
} from "@/data-access/schedule-generation";
import { assertPermission } from "@/lib/dal";
import { errorMessage, ValidationError } from "@/lib/errors";
import { redirectWithFlash, resolveReturnTo } from "@/lib/redirect";
import {
  generateScheduleSchema,
  scheduleRunActionSchema,
} from "@/lib/validators/schedule-generation";

const PATH = "/jadwal/generate";

function withRun(semesterId: string, runId: string) {
  const url = new URL(PATH, "http://localhost");
  if (semesterId) url.searchParams.set("semesterId", semesterId);
  url.searchParams.set("runId", runId);
  return `${url.pathname}${url.search}`;
}

export async function generateScheduleAction(formData: FormData) {
  const semesterId = String(formData.get("semesterId") ?? "");
  let userId: string | null = null;
  let failureOptions: {
    semesterId: string;
    maxConsecutive: number;
    restarts: number;
    timeLimitSeconds: number;
  } | null = null;
  try {
    const user = await assertPermission("manage:jadwal");
    userId = user.id;
    const parsed = generateScheduleSchema.safeParse({
      semesterId,
      maxConsecutive: formData.get("maxConsecutive"),
      restarts: formData.get("restarts"),
      timeLimitSeconds: formData.get("timeLimitSeconds"),
    });
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Opsi generate tidak valid.",
      );
    }
    failureOptions = parsed.data;
    const result = await createScheduleRun(parsed.data, user.id);
    revalidatePath(PATH);
    revalidatePath("/jadwal");
    const solverNote = result.payload.solver
      ? ` (${result.payload.solver.status})`
      : "";
    redirect(
      withRun(
        semesterId,
        result.run.id,
      ) +
        `&success=${encodeURIComponent(
          `Pratinjau dibuat${solverNote}: ${result.payload.rows.length} blok, semua slot terisi.`,
        )}`,
    );
  } catch (error) {
    if (isRedirectError(error)) throw error;
    const message = errorMessage(error);
    if (userId && failureOptions) {
      try {
        await recordScheduleGenerationFailure(
          {
            semesterId: failureOptions.semesterId,
            message,
            options: failureOptions,
          },
          userId,
        );
        revalidatePath(PATH);
      } catch (recordError) {
        console.error("Gagal menyimpan error generate jadwal", recordError);
      }
    }
    redirect(redirectWithFlash(formData, PATH, "error", message));
  }
}

export async function commitScheduleRunAction(formData: FormData) {
  const runId = String(formData.get("runId") ?? "");
  const semesterId = String(formData.get("semesterId") ?? "");
  try {
    const user = await assertPermission("manage:jadwal");
    const parsed = scheduleRunActionSchema.safeParse({ runId });
    if (!parsed.success) {
      throw new ValidationError("Draft tidak valid.");
    }
    const result = await commitScheduleRun(runId, user.id);
    revalidatePath(PATH);
    revalidatePath("/jadwal");
    revalidatePath("/dashboard");
    const message =
      result.skipped.length > 0
        ? `${result.committed} blok diterapkan, ${result.skipped.length} dilewati karena konflik.`
        : `${result.committed} blok jadwal berhasil diterapkan.`;
    redirect(
      redirectWithFlash(
        formData,
        `/jadwal?semesterId=${semesterId}`,
        "success",
        message,
      ),
    );
  } catch (error) {
    if (isRedirectError(error)) throw error;
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
}

export async function cancelScheduleRunAction(formData: FormData) {
  const runId = String(formData.get("runId") ?? "");
  try {
    const user = await assertPermission("manage:jadwal");
    await cancelScheduleRun(runId, user.id);
    revalidatePath(PATH);
  } catch (error) {
    redirect(redirectWithFlash(formData, PATH, "error", errorMessage(error)));
  }
  redirect(
    redirectWithFlash(
      formData,
      resolveReturnTo(formData, PATH),
      "success",
      "Draft generator dibatalkan.",
    ),
  );
}

export async function deleteScheduleRunAction(formData: FormData) {
  const runId = String(formData.get("runId") ?? "");
  try {
    const user = await assertPermission("manage:jadwal");
    const parsed = scheduleRunActionSchema.safeParse({ runId });
    if (!parsed.success) {
      throw new ValidationError("Riwayat generator tidak valid.");
    }
    await deleteScheduleRun(parsed.data.runId, user.id);
    revalidatePath(PATH);
  } catch (error) {
    redirect(
      redirectWithFlash(
        formData,
        resolveReturnTo(formData, PATH),
        "error",
        errorMessage(error),
      ),
    );
  }
  redirect(
    redirectWithFlash(
      formData,
      resolveReturnTo(formData, PATH),
      "success",
      "Riwayat generator dihapus.",
    ),
  );
}

function isRedirectError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}
