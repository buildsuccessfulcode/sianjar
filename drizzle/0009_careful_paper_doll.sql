CREATE TABLE "schedule_generation_errors" (
	"semester_id" uuid PRIMARY KEY NOT NULL,
	"message" text NOT NULL,
	"options" jsonb,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "schedule_generation_errors" ADD CONSTRAINT "schedule_generation_errors_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_generation_errors" ADD CONSTRAINT "schedule_generation_errors_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;