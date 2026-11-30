import { z } from "zod";

import { uuidSchema } from "./common";

export const classSubjectSchema = z.object({
  classId: uuidSchema,
  subjectId: uuidSchema,
  weeklyPeriods: z.coerce
    .number()
    .int("JP harus bilangan bulat")
    .min(1, "JP minimal 1")
    .max(40, "JP maksimal 40"),
});

export type ClassSubjectInput = z.infer<typeof classSubjectSchema>;

export const classSubjectBulkEntrySchema = z.object({
  subjectId: uuidSchema,
  weeklyPeriods: z.coerce
    .number()
    .int("JP harus bilangan bulat")
    .min(1, "JP minimal 1")
    .max(40, "JP maksimal 40"),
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
  weeklyPeriods: z.coerce
    .number()
    .int("JP harus bilangan bulat")
    .min(1, "JP minimal 1")
    .max(40, "JP maksimal 40"),
});

export type CurriculumImportRow = z.infer<typeof curriculumImportRowSchema>;

export const teachingAssignmentEntrySchema = z.object({
  teacherId: uuidSchema,
  weeklyPeriods: z.coerce.number().int().min(1).max(40),
});

export type TeachingAssignmentEntry = z.infer<
  typeof teachingAssignmentEntrySchema
>;

export const teachingAssignmentsSchema = z.object({
  classSubjectId: uuidSchema,
  assignments: z.array(teachingAssignmentEntrySchema),
});

export type TeachingAssignmentsInput = z.infer<
  typeof teachingAssignmentsSchema
>;
