import { z } from "zod";

import { uuidSchema } from "./common";

function emptyToNull(value: unknown) {
  if (value === undefined || value === null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

const sessionPeriodsSchema = z.preprocess(
  emptyToNull,
  z.coerce
    .number()
    .int("JP per pertemuan harus bilangan bulat")
    .min(1, "JP per pertemuan minimal 1")
    .max(40, "JP per pertemuan maksimal 40")
    .nullable(),
);

function assertSessionWithinWeekly(value: {
  sessionPeriods: number | null;
  weeklyPeriods: number;
}) {
  return value.sessionPeriods === null || value.sessionPeriods <= value.weeklyPeriods;
}

const sessionWithinWeeklyMessage = {
  message: "JP per pertemuan tidak boleh melebihi JP per minggu",
  path: ["sessionPeriods"],
};

export const classSubjectSchema = z
  .object({
    classId: uuidSchema,
    subjectId: uuidSchema,
    weeklyPeriods: z.coerce
      .number()
      .int("JP harus bilangan bulat")
      .min(1, "JP minimal 1")
      .max(40, "JP maksimal 40"),
    sessionPeriods: sessionPeriodsSchema,
  })
  .refine(assertSessionWithinWeekly, sessionWithinWeeklyMessage);

export type ClassSubjectInput = z.infer<typeof classSubjectSchema>;

export const classSubjectBulkEntrySchema = z
  .object({
    subjectId: uuidSchema,
    weeklyPeriods: z.coerce
      .number()
      .int("JP harus bilangan bulat")
      .min(1, "JP minimal 1")
      .max(40, "JP maksimal 40"),
    sessionPeriods: sessionPeriodsSchema,
  })
  .refine(assertSessionWithinWeekly, sessionWithinWeeklyMessage);

export const classSubjectsBulkSchema = z.object({
  classId: uuidSchema,
  entries: z
    .array(classSubjectBulkEntrySchema)
    .min(1, "Pilih minimal satu mapel."),
});

export type ClassSubjectsBulkInput = z.infer<typeof classSubjectsBulkSchema>;

export const curriculumImportRowSchema = z
  .object({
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
    weeklyPeriods: z.coerce
      .number()
      .int("JP harus bilangan bulat")
      .min(1, "JP minimal 1")
      .max(40, "JP maksimal 40"),
    sessionPeriods: sessionPeriodsSchema,
  })
  .refine(assertSessionWithinWeekly, sessionWithinWeeklyMessage);

export type CurriculumImportRow = z.infer<typeof curriculumImportRowSchema>;

export const teachingAssignmentEntrySchema = z.object({
  teacherId: uuidSchema,
  weeklyPeriods: z.coerce.number().int().min(1).max(40),
});

export type TeachingAssignmentEntry = z.infer<
  typeof teachingAssignmentEntrySchema
>;

export const classSubjectUpdateSchema = z
  .object({
    classSubjectId: uuidSchema,
    weeklyPeriods: z.coerce
      .number()
      .int("JP harus bilangan bulat")
      .min(1, "JP minimal 1")
      .max(40, "JP maksimal 40"),
    sessionPeriods: sessionPeriodsSchema,
    assignments: z.array(teachingAssignmentEntrySchema),
  })
  .refine(assertSessionWithinWeekly, sessionWithinWeeklyMessage);

export type ClassSubjectUpdateInput = z.infer<typeof classSubjectUpdateSchema>;
