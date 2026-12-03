import { z } from "zod";

import { uuidSchema } from "./common";

function emptyToNull(value: unknown) {
  if (value === undefined || value === null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

function toNumberList(value: unknown) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    return value
      .split(/[\s,;]+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
  }
  return value;
}

const sessionSizesSchema = z.preprocess(
  (value) => emptyToNull(toNumberList(value)),
  z
    .array(
      z.coerce
        .number()
        .int("Ukuran sesi harus bilangan bulat")
        .min(1, "Ukuran sesi minimal 1")
        .max(40, "Ukuran sesi maksimal 40"),
    )
    .min(1, "Isi minimal satu ukuran sesi")
    .max(40, "Maksimal 40 sesi per guru")
    .nullable(),
);

const weeklyPeriodsSchema = z.coerce
  .number()
  .int("JP harus bilangan bulat")
  .min(1, "JP minimal 1")
  .max(40, "JP maksimal 40");

export const classSubjectSchema = z.object({
  classId: uuidSchema,
  subjectId: uuidSchema,
  weeklyPeriods: weeklyPeriodsSchema,
});

export type ClassSubjectInput = z.infer<typeof classSubjectSchema>;

export const classSubjectBulkEntrySchema = z.object({
  subjectId: uuidSchema,
  weeklyPeriods: weeklyPeriodsSchema,
});

export const classSubjectsBulkSchema = z.object({
  classId: uuidSchema,
  entries: z
    .array(classSubjectBulkEntrySchema)
    .min(1, "Pilih minimal satu mapel."),
});

export type ClassSubjectsBulkInput = z.infer<typeof classSubjectsBulkSchema>;

export const curriculumImportRowSchema = z.object({
  classLabel: z
    .string()
    .trim()
    .min(1, "Kelas wajib diisi")
    .max(50, "Nama kelas terlalu panjang"),
  subjectCode: z
    .string()
    .trim()
    .min(1, "Kode mapel wajib diisi")
    .max(20, "Kode mapel terlalu panjang"),
  weeklyPeriods: weeklyPeriodsSchema,
});

export type CurriculumImportRow = z.infer<typeof curriculumImportRowSchema>;

export const teachingAssignmentEntrySchema = z
  .object({
    teacherId: uuidSchema,
    weeklyPeriods: weeklyPeriodsSchema,
    sessionSizes: sessionSizesSchema,
  })
  .refine(
    (value) =>
      value.sessionSizes === null ||
      value.sessionSizes.reduce((total, size) => total + size, 0) ===
        value.weeklyPeriods,
    {
      message: "Total sesi harus sama dengan JP guru",
      path: ["sessionSizes"],
    },
  );

export type TeachingAssignmentEntry = z.infer<
  typeof teachingAssignmentEntrySchema
>;

export const classSubjectUpdateSchema = z.object({
  classSubjectId: uuidSchema,
  weeklyPeriods: weeklyPeriodsSchema,
  assignments: z.array(teachingAssignmentEntrySchema),
});

export type ClassSubjectUpdateInput = z.infer<typeof classSubjectUpdateSchema>;
