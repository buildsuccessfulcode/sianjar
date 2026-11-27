import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { users } from "./auth";
import {
  classes,
  semesters,
  students,
  subjects,
} from "./academic";
import {
  assessmentModeEnum,
  assessmentStatusEnum,
  attendancePolicyEnum,
  finalGradeStatusEnum,
} from "./enums";

export const assessmentCategories = pgTable(
  "assessment_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 80 }).notNull(),
    defaultMode: assessmentModeEnum("default_mode").notNull(),
    sortOrder: smallint("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("assessment_categories_name_mode_unique")
      .on(t.name, t.defaultMode)
      .where(sql`${t.deletedAt} IS NULL`),
    index("assessment_categories_active_idx").on(t.isActive, t.sortOrder),
  ],
);

export const gradingSchemes = pgTable(
  "grading_schemes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    semesterId: uuid("semester_id")
      .notNull()
      .references(() => semesters.id),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    attendanceWeight: numeric("attendance_weight", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0"),
    formativeWeight: numeric("formative_weight", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0"),
    summativeWeight: numeric("summative_weight", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0"),
    attendancePolicy: attendancePolicyEnum("attendance_policy")
      .notNull()
      .default("ALPA_ONLY"),
    kktp: numeric("kktp", { precision: 5, scale: 2 }),
    rounding: smallint("rounding").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("grading_schemes_semester_subject_unique")
      .on(t.semesterId, t.subjectId)
      .where(sql`${t.deletedAt} IS NULL`),
    index("grading_schemes_subject_idx").on(t.subjectId),
    check(
      "chk_grading_scheme_weights_non_negative",
      sql`${t.attendanceWeight} >= 0 AND ${t.formativeWeight} >= 0 AND ${t.summativeWeight} >= 0`,
    ),
    check(
      "chk_grading_scheme_weights_total",
      sql`${t.attendanceWeight} + ${t.formativeWeight} + ${t.summativeWeight} = 100`,
    ),
    check(
      "chk_grading_scheme_rounding",
      sql`${t.rounding} BETWEEN 0 AND 2`,
    ),
  ],
);

export const assessments = pgTable(
  "assessments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    semesterId: uuid("semester_id")
      .notNull()
      .references(() => semesters.id),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    teacherId: uuid("teacher_id")
      .notNull()
      .references(() => users.id),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => assessmentCategories.id),
    mode: assessmentModeEnum("mode").notNull(),
    title: varchar("title", { length: 150 }).notNull(),
    date: date("date"),
    maxScore: numeric("max_score", { precision: 5, scale: 2 })
      .notNull()
      .default("100"),
    weight: numeric("weight", { precision: 5, scale: 2 }),
    status: assessmentStatusEnum("status").notNull().default("DRAFT"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("assessments_scope_title_unique")
      .on(t.semesterId, t.classId, t.subjectId, t.title)
      .where(sql`${t.deletedAt} IS NULL`),
    index("assessments_scope_idx").on(
      t.semesterId,
      t.classId,
      t.subjectId,
    ),
    index("assessments_teacher_idx").on(t.teacherId, t.semesterId),
    index("assessments_category_idx").on(t.categoryId),
    check("chk_assessment_max_score", sql`${t.maxScore} > 0`),
    check(
      "chk_assessment_weight",
      sql`${t.weight} IS NULL OR ${t.weight} >= 0`,
    ),
  ],
);

export const gradeEntries = pgTable(
  "grade_entries",
  {
    assessmentId: uuid("assessment_id")
      .notNull()
      .references(() => assessments.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id),
    score: numeric("score", { precision: 5, scale: 2 }),
    remedialScore: numeric("remedial_score", { precision: 5, scale: 2 }),
    note: varchar("note", { length: 255 }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.assessmentId, t.studentId] }),
    index("grade_entries_student_idx").on(t.studentId),
    check(
      "chk_grade_entry_score",
      sql`${t.score} IS NULL OR ${t.score} >= 0`,
    ),
    check(
      "chk_grade_entry_remedial_score",
      sql`${t.remedialScore} IS NULL OR ${t.remedialScore} >= 0`,
    ),
  ],
);

export const finalGrades = pgTable(
  "final_grades",
  {
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id),
    semesterId: uuid("semester_id")
      .notNull()
      .references(() => semesters.id),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id),
    schemeId: uuid("scheme_id").references(() => gradingSchemes.id, {
      onDelete: "set null",
    }),
    formativeScore: numeric("formative_score", {
      precision: 5,
      scale: 2,
    }),
    summativeScore: numeric("summative_score", {
      precision: 5,
      scale: 2,
    }),
    attendanceScore: numeric("attendance_score", {
      precision: 5,
      scale: 2,
    }),
    finalScore: numeric("final_score", { precision: 5, scale: 2 }).notNull(),
    weightsSnapshot: jsonb("weights_snapshot").notNull(),
    status: finalGradeStatusEnum("status").notNull().default("DRAFT"),
    calculatedAt: timestamp("calculated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: uuid("locked_by").references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.studentId, t.semesterId, t.subjectId] }),
    index("final_grades_scope_idx").on(
      t.semesterId,
      t.classId,
      t.subjectId,
    ),
    check(
      "chk_final_grade_formative",
      sql`${t.formativeScore} IS NULL OR ${t.formativeScore} BETWEEN 0 AND 100`,
    ),
    check(
      "chk_final_grade_summative",
      sql`${t.summativeScore} IS NULL OR ${t.summativeScore} BETWEEN 0 AND 100`,
    ),
    check(
      "chk_final_grade_attendance",
      sql`${t.attendanceScore} IS NULL OR ${t.attendanceScore} BETWEEN 0 AND 100`,
    ),
    check(
      "chk_final_grade_final",
      sql`${t.finalScore} BETWEEN 0 AND 100`,
    ),
  ],
);
