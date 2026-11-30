import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth";
import { classes, subjects } from "./academic";

export const classSubjects = pgTable(
  "class_subjects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    weeklyPeriods: smallint("weekly_periods").notNull(),
    sessionPeriods: smallint("session_periods"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_class_subject").on(t.classId, t.subjectId),
    index("idx_class_subjects_subject").on(t.subjectId),
    check(
      "chk_class_subject_weekly_periods",
      sql`${t.weeklyPeriods} BETWEEN 1 AND 40`,
    ),
    check(
      "chk_class_subject_session_periods",
      sql`${t.sessionPeriods} IS NULL OR ${t.sessionPeriods} BETWEEN 1 AND 40`,
    ),
  ],
);

export const teachingAssignments = pgTable(
  "teaching_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    classSubjectId: uuid("class_subject_id")
      .notNull()
      .references(() => classSubjects.id, { onDelete: "cascade" }),
    teacherId: uuid("teacher_id")
      .notNull()
      .references(() => users.id),
    weeklyPeriods: smallint("weekly_periods").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_teaching_assignment").on(t.classSubjectId, t.teacherId),
    index("idx_teaching_assignments_teacher").on(t.teacherId),
    check(
      "chk_teaching_assignment_weekly_periods",
      sql`${t.weeklyPeriods} BETWEEN 1 AND 40`,
    ),
  ],
);
