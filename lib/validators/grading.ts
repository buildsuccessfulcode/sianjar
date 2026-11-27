import { z } from "zod";

import { dateString, optionalUuid, uuidSchema } from "./common";

export const assessmentModeSchema = z.enum(["FORMATIF", "SUMATIF"]);
export const assessmentStatusSchema = z.enum([
  "DRAFT",
  "SUBMITTED",
  "LOCKED",
]);
export const attendancePolicySchema = z.enum([
  "ALPA_ONLY",
  "ALL_ABSENCES",
]);

const weightSchema = z.coerce
  .number()
  .min(0, "Bobot tidak boleh negatif")
  .max(100, "Bobot maksimal 100");

export const assessmentCategorySchema = z.object({
  id: optionalUuid,
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter")
    .max(80, "Nama kategori maksimal 80 karakter"),
  defaultMode: assessmentModeSchema,
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  isActive: z
    .enum(["true", "false"])
    .optional()
    .transform((value) =>
      value === undefined ? undefined : value === "true",
    ),
});

export type AssessmentCategoryInput = z.infer<
  typeof assessmentCategorySchema
>;

export const gradingSchemeSchema = z
  .object({
    semesterId: uuidSchema,
    subjectId: uuidSchema,
    attendanceWeight: weightSchema,
    formativeWeight: weightSchema,
    summativeWeight: weightSchema,
    attendancePolicy: attendancePolicySchema,
    kktp: z
      .union([z.literal(""), z.coerce.number().min(0).max(100)])
      .optional()
      .transform((value) => (value === "" || value === undefined ? null : value)),
    rounding: z.coerce.number().int().min(0).max(2).default(0),
  })
  .superRefine((value, ctx) => {
    const total =
      value.attendanceWeight +
      value.formativeWeight +
      value.summativeWeight;
    if (Math.abs(total - 100) > 0.001) {
      ctx.addIssue({
        code: "custom",
        path: ["attendanceWeight"],
        message: "Total bobot absensi, formatif, dan sumatif harus 100%.",
      });
    }
  });

export type GradingSchemeInput = z.infer<typeof gradingSchemeSchema>;

export const assessmentSchema = z.object({
  semesterId: uuidSchema,
  classId: uuidSchema,
  subjectId: uuidSchema,
  categoryId: uuidSchema,
  mode: assessmentModeSchema,
  title: z
    .string()
    .trim()
    .min(2, "Judul asesmen minimal 2 karakter")
    .max(150, "Judul asesmen maksimal 150 karakter"),
  date: z
    .union([z.literal(""), dateString])
    .optional()
    .transform((value) => (value ? value : undefined)),
  maxScore: z.coerce
    .number()
    .positive("Nilai maksimum harus lebih dari 0")
    .max(1000, "Nilai maksimum maksimal 1000"),
  weight: z
    .union([z.literal(""), z.coerce.number().min(0).max(1000)])
    .optional()
    .transform((value) => (value === "" || value === undefined ? null : value)),
});

export type AssessmentInput = z.infer<typeof assessmentSchema>;

export const gradeEntrySchema = z.object({
  studentId: uuidSchema,
  score: z
    .union([z.literal(""), z.coerce.number().min(0)])
    .optional()
    .transform((value) => (value === "" || value === undefined ? null : value)),
  note: z
    .string()
    .trim()
    .max(255, "Catatan maksimal 255 karakter")
    .optional()
    .transform((value) => (value ? value : null)),
});

export type GradeEntryInput = z.infer<typeof gradeEntrySchema>;

export const finalizeGradesSchema = z.object({
  semesterId: uuidSchema,
  classId: uuidSchema,
  subjectId: uuidSchema,
});

export type FinalizeGradesInput = z.infer<typeof finalizeGradesSchema>;

export const unlockGradesSchema = finalizeGradesSchema.extend({
  reason: z
    .string()
    .trim()
    .min(5, "Alasan unlock minimal 5 karakter")
    .max(255, "Alasan unlock maksimal 255 karakter"),
});

export type UnlockGradesInput = z.infer<typeof unlockGradesSchema>;
