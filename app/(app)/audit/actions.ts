"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  deleteAuditLog,
  deleteAuditLogsByFilters,
  purgeAuditLogsOlderThan,
} from "@/data-access/audit";
import { assertPermission } from "@/lib/dal";
import { errorMessage, ValidationError } from "@/lib/errors";
import { redirectWithFlash, resolveReturnTo } from "@/lib/redirect";
import {
  auditBulkDeleteSchema,
  auditDeleteSchema,
  auditPurgeSchema,
} from "@/lib/validators/audit";

const PATH = "/audit";

function formValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function deleteAuditLogAction(formData: FormData) {
  try {
    const user = await assertPermission("delete:audit_log");
    const parsed = auditDeleteSchema.safeParse({ id: formValue(formData, "id") });
    if (!parsed.success) {
      throw new ValidationError("Audit log tidak valid.");
    }
    const result = await deleteAuditLog(parsed.data.id, user.id);
    revalidatePath(PATH);
    redirect(
      redirectWithFlash(
        formData,
        resolveReturnTo(formData, PATH),
        "success",
        result.deleted > 0 ? "Audit log dihapus." : "Audit log sudah tidak ada.",
      ),
    );
  } catch (error) {
    if (isRedirectError(error)) throw error;
    redirect(
      redirectWithFlash(
        formData,
        resolveReturnTo(formData, PATH),
        "error",
        errorMessage(error),
      ),
    );
  }
}

export async function bulkDeleteAuditLogsAction(formData: FormData) {
  try {
    const user = await assertPermission("delete:audit_log");
    const parsed = auditBulkDeleteSchema.safeParse({
      q: formValue(formData, "q"),
      action: formValue(formData, "action"),
      entityType: formValue(formData, "entityType"),
      dateFrom: formValue(formData, "dateFrom"),
      dateTo: formValue(formData, "dateTo"),
    });
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Filter audit tidak valid.",
      );
    }
    const result = await deleteAuditLogsByFilters(parsed.data, user.id);
    revalidatePath(PATH);
    redirect(
      redirectWithFlash(
        formData,
        resolveReturnTo(formData, PATH),
        "success",
        result.deleted > 0
          ? `${result.deleted} audit log dihapus.`
          : "Tidak ada audit log yang cocok.",
      ),
    );
  } catch (error) {
    if (isRedirectError(error)) throw error;
    redirect(
      redirectWithFlash(
        formData,
        resolveReturnTo(formData, PATH),
        "error",
        errorMessage(error),
      ),
    );
  }
}

export async function purgeAuditLogsAction(formData: FormData) {
  try {
    const user = await assertPermission("delete:audit_log");
    const parsed = auditPurgeSchema.safeParse({
      months: formValue(formData, "months"),
    });
    if (!parsed.success) {
      throw new ValidationError("Rentang retensi audit tidak valid.");
    }
    const result = await purgeAuditLogsOlderThan(
      parsed.data.months,
      user.id,
    );
    revalidatePath(PATH);
    redirect(
      redirectWithFlash(
        formData,
        resolveReturnTo(formData, PATH),
        "success",
        result.deleted > 0
          ? `${result.deleted} audit log lebih lama dari ${parsed.data.months} bulan dihapus.`
          : `Tidak ada audit log lebih lama dari ${parsed.data.months} bulan.`,
      ),
    );
  } catch (error) {
    if (isRedirectError(error)) throw error;
    redirect(
      redirectWithFlash(
        formData,
        resolveReturnTo(formData, PATH),
        "error",
        errorMessage(error),
      ),
    );
  }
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
