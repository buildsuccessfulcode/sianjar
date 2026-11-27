import { z } from "zod";

import { dateString, optionalText, uuidSchema } from "./common";

const checkbox = z.preprocess(
  (value) => value === "on" || value === "true" || value === true,
  z.boolean(),
);

export const calendarEventKindSchema = z.enum([
  "HOLIDAY",
  "EXAM",
  "EVENT",
  "OTHER",
]);

export const calendarEventSchema = z
  .object({
    semesterId: uuidSchema,
    name: z.string().trim().min(1, "Nama event wajib diisi").max(120),
    kind: calendarEventKindSchema.default("HOLIDAY"),
    affectsJournal: checkbox.optional().default(true),
    startDate: dateString,
    endDate: dateString,
    note: optionalText,
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "Tanggal selesai tidak boleh sebelum tanggal mulai",
    path: ["endDate"],
  });

export type CalendarEventInput = z.infer<typeof calendarEventSchema>;

export const quickHolidaySchema = z.object({
  semesterId: uuidSchema,
  date: dateString,
  name: z.string().trim().min(1).max(120).default("Hari libur"),
});
