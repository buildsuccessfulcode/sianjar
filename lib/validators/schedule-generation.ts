import { z } from "zod";

import { uuidSchema } from "./common";

export const generateScheduleSchema = z.object({
  semesterId: uuidSchema,
  maxConsecutive: z.coerce.number().int().min(1).max(6).default(2),
  restarts: z.coerce.number().int().min(1).max(60).default(24),
});

export type GenerateScheduleInput = z.infer<typeof generateScheduleSchema>;

export const scheduleRunActionSchema = z.object({
  runId: uuidSchema,
});
