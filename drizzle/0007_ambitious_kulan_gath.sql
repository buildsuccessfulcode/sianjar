ALTER TABLE "class_subjects" DROP CONSTRAINT "chk_class_subject_session_periods";--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD COLUMN "session_sizes" smallint[];--> statement-breakpoint
UPDATE "teaching_assignments" AS ta
SET "session_sizes" = sub.sizes
FROM (
  SELECT
    ta2.id,
    ARRAY(
      SELECT LEAST(
        cs.session_periods,
        ta2.weekly_periods - gs.i * cs.session_periods
      )::smallint
      FROM generate_series(
        0,
        CEIL(ta2.weekly_periods::numeric / cs.session_periods)::int - 1
      ) AS gs(i)
      WHERE ta2.weekly_periods - gs.i * cs.session_periods > 0
      ORDER BY gs.i
    ) AS sizes
  FROM "teaching_assignments" ta2
  JOIN "class_subjects" cs ON cs.id = ta2.class_subject_id
  WHERE cs.session_periods IS NOT NULL AND cs.session_periods > 1
) AS sub
WHERE ta.id = sub.id;--> statement-breakpoint
ALTER TABLE "class_subjects" DROP COLUMN "session_periods";