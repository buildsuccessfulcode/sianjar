import { z } from "zod";

import { dateString, optionalText, uuidSchema } from "./common";

export const auditDeleteSchema = z.object({
  id: uuidSchema,
});

const optionalDate = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  dateString.optional(),
);

export const auditFilterSchema = z.object({
  q: optionalText,
  action: optionalText,
  entityType: optionalText,
  dateFrom: optionalDate,
  dateTo: optionalDate,
});

export const auditBulkDeleteSchema = auditFilterSchema.refine(
  (value) =>
    Boolean(
      value.q ||
        value.action ||
        value.entityType ||
        value.dateFrom ||
        value.dateTo,
    ),
  {
    message: "Pilih minimal satu filter sebelum menghapus audit.",
    path: ["q"],
  },
);

export const auditPurgeSchema = z.object({
  months: z.coerce.number().int().min(1).max(120).default(12),
});

export type AuditFilterInput = z.infer<typeof auditFilterSchema>;
