CREATE TYPE "public"."assessment_mode" AS ENUM('FORMATIF', 'SUMATIF');--> statement-breakpoint
CREATE TYPE "public"."assessment_status" AS ENUM('DRAFT', 'SUBMITTED', 'LOCKED');--> statement-breakpoint
CREATE TYPE "public"."attendance_policy" AS ENUM('ALPA_ONLY', 'ALL_ABSENCES');--> statement-breakpoint
CREATE TYPE "public"."final_grade_status" AS ENUM('DRAFT', 'FINAL', 'LOCKED');--> statement-breakpoint
CREATE TABLE "assessment_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(80) NOT NULL,
	"default_mode" "assessment_mode",
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"semester_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"teacher_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"mode" "assessment_mode" NOT NULL,
	"title" varchar(150) NOT NULL,
	"date" date,
	"max_score" numeric(5, 2) DEFAULT '100' NOT NULL,
	"weight" numeric(5, 2),
	"status" "assessment_status" DEFAULT 'DRAFT' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "chk_assessment_max_score" CHECK ("assessments"."max_score" > 0),
	CONSTRAINT "chk_assessment_weight" CHECK ("assessments"."weight" IS NULL OR "assessments"."weight" >= 0)
);
--> statement-breakpoint
CREATE TABLE "final_grades" (
	"student_id" uuid NOT NULL,
	"semester_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"scheme_id" uuid,
	"formative_score" numeric(5, 2),
	"summative_score" numeric(5, 2),
	"attendance_score" numeric(5, 2),
	"final_score" numeric(5, 2) NOT NULL,
	"weights_snapshot" jsonb NOT NULL,
	"status" "final_grade_status" DEFAULT 'DRAFT' NOT NULL,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"locked_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "final_grades_student_id_semester_id_subject_id_pk" PRIMARY KEY("student_id","semester_id","subject_id"),
	CONSTRAINT "chk_final_grade_formative" CHECK ("final_grades"."formative_score" IS NULL OR "final_grades"."formative_score" BETWEEN 0 AND 100),
	CONSTRAINT "chk_final_grade_summative" CHECK ("final_grades"."summative_score" IS NULL OR "final_grades"."summative_score" BETWEEN 0 AND 100),
	CONSTRAINT "chk_final_grade_attendance" CHECK ("final_grades"."attendance_score" IS NULL OR "final_grades"."attendance_score" BETWEEN 0 AND 100),
	CONSTRAINT "chk_final_grade_final" CHECK ("final_grades"."final_score" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "grade_entries" (
	"assessment_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"score" numeric(5, 2),
	"remedial_score" numeric(5, 2),
	"note" varchar(255),
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grade_entries_assessment_id_student_id_pk" PRIMARY KEY("assessment_id","student_id"),
	CONSTRAINT "chk_grade_entry_score" CHECK ("grade_entries"."score" IS NULL OR "grade_entries"."score" >= 0),
	CONSTRAINT "chk_grade_entry_remedial_score" CHECK ("grade_entries"."remedial_score" IS NULL OR "grade_entries"."remedial_score" >= 0)
);
--> statement-breakpoint
CREATE TABLE "grading_schemes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"semester_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"attendance_weight" numeric(5, 2) DEFAULT '0' NOT NULL,
	"formative_weight" numeric(5, 2) DEFAULT '0' NOT NULL,
	"summative_weight" numeric(5, 2) DEFAULT '0' NOT NULL,
	"attendance_policy" "attendance_policy" DEFAULT 'ALPA_ONLY' NOT NULL,
	"kktp" numeric(5, 2),
	"rounding" smallint DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "chk_grading_scheme_weights_non_negative" CHECK ("grading_schemes"."attendance_weight" >= 0 AND "grading_schemes"."formative_weight" >= 0 AND "grading_schemes"."summative_weight" >= 0),
	CONSTRAINT "chk_grading_scheme_weights_total" CHECK ("grading_schemes"."attendance_weight" + "grading_schemes"."formative_weight" + "grading_schemes"."summative_weight" = 100),
	CONSTRAINT "chk_grading_scheme_rounding" CHECK ("grading_schemes"."rounding" BETWEEN 0 AND 2)
);
--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_category_id_assessment_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."assessment_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "final_grades" ADD CONSTRAINT "final_grades_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "final_grades" ADD CONSTRAINT "final_grades_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "final_grades" ADD CONSTRAINT "final_grades_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "final_grades" ADD CONSTRAINT "final_grades_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "final_grades" ADD CONSTRAINT "final_grades_scheme_id_grading_schemes_id_fk" FOREIGN KEY ("scheme_id") REFERENCES "public"."grading_schemes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "final_grades" ADD CONSTRAINT "final_grades_locked_by_users_id_fk" FOREIGN KEY ("locked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_entries" ADD CONSTRAINT "grade_entries_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_entries" ADD CONSTRAINT "grade_entries_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_entries" ADD CONSTRAINT "grade_entries_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_schemes" ADD CONSTRAINT "grading_schemes_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_schemes" ADD CONSTRAINT "grading_schemes_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_schemes" ADD CONSTRAINT "grading_schemes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_categories_name_unique" ON "assessment_categories" USING btree ("name") WHERE "assessment_categories"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "assessment_categories_active_idx" ON "assessment_categories" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "assessments_scope_title_unique" ON "assessments" USING btree ("semester_id","class_id","subject_id","title") WHERE "assessments"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "assessments_scope_idx" ON "assessments" USING btree ("semester_id","class_id","subject_id");--> statement-breakpoint
CREATE INDEX "assessments_teacher_idx" ON "assessments" USING btree ("teacher_id","semester_id");--> statement-breakpoint
CREATE INDEX "assessments_category_idx" ON "assessments" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "final_grades_scope_idx" ON "final_grades" USING btree ("semester_id","class_id","subject_id");--> statement-breakpoint
CREATE INDEX "grade_entries_student_idx" ON "grade_entries" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "grading_schemes_semester_subject_unique" ON "grading_schemes" USING btree ("semester_id","subject_id") WHERE "grading_schemes"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "grading_schemes_subject_idx" ON "grading_schemes" USING btree ("subject_id");