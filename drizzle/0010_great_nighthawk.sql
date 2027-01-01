DROP INDEX "uq_schedule_teacher_slot";--> statement-breakpoint
DROP INDEX "uq_schedule_class_slot";--> statement-breakpoint
CREATE UNIQUE INDEX "uq_schedule_teacher_slot" ON "schedules" USING btree ("semester_id","teacher_id","day_of_week","period_start") WHERE "schedules"."deleted_at" IS NULL AND "schedules"."is_active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_schedule_class_slot" ON "schedules" USING btree ("semester_id","class_id","day_of_week","period_start") WHERE "schedules"."deleted_at" IS NULL AND "schedules"."is_active" = true;