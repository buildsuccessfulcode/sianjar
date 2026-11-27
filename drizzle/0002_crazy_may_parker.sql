CREATE TYPE "public"."calendar_event_kind" AS ENUM('HOLIDAY', 'EXAM', 'EVENT', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."schedule_run_status" AS ENUM('DRAFT', 'COMMITTED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "class_subjects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"weekly_periods" smallint NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_class_subject_weekly_periods" CHECK ("class_subjects"."weekly_periods" BETWEEN 1 AND 40)
);
--> statement-breakpoint
CREATE TABLE "teaching_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"class_subject_id" uuid NOT NULL,
	"teacher_id" uuid NOT NULL,
	"weekly_periods" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_teaching_assignment_weekly_periods" CHECK ("teaching_assignments"."weekly_periods" BETWEEN 1 AND 40)
);
--> statement-breakpoint
CREATE TABLE "schedule_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"semester_id" uuid NOT NULL,
	"status" "schedule_run_status" DEFAULT 'DRAFT' NOT NULL,
	"created_by" uuid NOT NULL,
	"payload" jsonb,
	"summary" jsonb,
	"committed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "semester_calendar_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"semester_id" uuid NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"name" varchar(120) NOT NULL,
	"kind" "calendar_event_kind" DEFAULT 'HOLIDAY' NOT NULL,
	"affects_journal" boolean DEFAULT true NOT NULL,
	"note" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_calendar_event_range" CHECK ("semester_calendar_events"."end_date" >= "semester_calendar_events"."start_date")
);
--> statement-breakpoint
CREATE TABLE "semester_days" (
	"semester_id" uuid NOT NULL,
	"day_of_week" smallint NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "semester_days_semester_id_day_of_week_pk" PRIMARY KEY("semester_id","day_of_week"),
	CONSTRAINT "chk_semester_day_of_week" CHECK ("semester_days"."day_of_week" BETWEEN 1 AND 7)
);
--> statement-breakpoint
DROP INDEX "idx_time_slots_semester";--> statement-breakpoint
DROP INDEX "uq_time_slot_semester_period";--> statement-breakpoint
ALTER TABLE "time_slots" ADD COLUMN "day_of_week" smallint;--> statement-breakpoint
INSERT INTO "semester_days" ("semester_id", "day_of_week", "is_active")
SELECT "semesters"."id", "days"."day_of_week", ("days"."day_of_week" BETWEEN 1 AND 5)
FROM "semesters"
CROSS JOIN (SELECT generate_series(1, 7) AS "day_of_week") AS "days"
ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "time_slots" SET "day_of_week" = 1;--> statement-breakpoint
INSERT INTO "time_slots" ("semester_id", "day_of_week", "label", "kind", "period_number", "start_time", "end_time", "created_at", "updated_at")
SELECT "time_slots"."semester_id", "days"."day_of_week", "time_slots"."label", "time_slots"."kind", "time_slots"."period_number", "time_slots"."start_time", "time_slots"."end_time", "time_slots"."created_at", "time_slots"."updated_at"
FROM "time_slots"
CROSS JOIN (VALUES (2), (3), (4), (5)) AS "days"("day_of_week")
WHERE "time_slots"."day_of_week" = 1;--> statement-breakpoint
ALTER TABLE "time_slots" ALTER COLUMN "day_of_week" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_subjects" ADD CONSTRAINT "class_subjects_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_class_subject_id_class_subjects_id_fk" FOREIGN KEY ("class_subject_id") REFERENCES "public"."class_subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_runs" ADD CONSTRAINT "schedule_runs_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_runs" ADD CONSTRAINT "schedule_runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semester_calendar_events" ADD CONSTRAINT "semester_calendar_events_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semester_calendar_events" ADD CONSTRAINT "semester_calendar_events_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "semester_days" ADD CONSTRAINT "semester_days_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_class_subject" ON "class_subjects" USING btree ("class_id","subject_id");--> statement-breakpoint
CREATE INDEX "idx_class_subjects_subject" ON "class_subjects" USING btree ("subject_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_teaching_assignment" ON "teaching_assignments" USING btree ("class_subject_id","teacher_id");--> statement-breakpoint
CREATE INDEX "idx_teaching_assignments_teacher" ON "teaching_assignments" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "idx_schedule_runs_semester_status" ON "schedule_runs" USING btree ("semester_id","status");--> statement-breakpoint
CREATE INDEX "idx_schedule_runs_created" ON "schedule_runs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_calendar_events_semester_range" ON "semester_calendar_events" USING btree ("semester_id","start_date","end_date");--> statement-breakpoint
CREATE INDEX "idx_time_slots_semester_day" ON "time_slots" USING btree ("semester_id","day_of_week","start_time");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_time_slot_semester_day_period" ON "time_slots" USING btree ("semester_id","day_of_week","period_number") WHERE "time_slots"."period_number" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "time_slots" ADD CONSTRAINT "chk_time_slot_day_of_week" CHECK ("time_slots"."day_of_week" BETWEEN 1 AND 7);
