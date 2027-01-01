CREATE TABLE "session_patterns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"weekly_periods" smallint NOT NULL,
	"sizes" smallint[] NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_session_pattern_weekly_periods" CHECK ("session_patterns"."weekly_periods" BETWEEN 1 AND 40),
	CONSTRAINT "chk_session_pattern_sizes_length" CHECK (array_length("session_patterns"."sizes", 1) BETWEEN 1 AND 40)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_session_pattern" ON "session_patterns" USING btree ("weekly_periods","sizes");--> statement-breakpoint
CREATE INDEX "idx_session_patterns_weekly" ON "session_patterns" USING btree ("weekly_periods");--> statement-breakpoint
WITH "existing_patterns" AS (
	SELECT DISTINCT
		"weekly_periods",
		ARRAY(SELECT x FROM unnest("session_sizes") AS t(x) ORDER BY x DESC) AS "sizes"
	FROM "teaching_assignments"
	WHERE "session_sizes" IS NOT NULL
		AND array_length("session_sizes", 1) > 0
), "ranked_patterns" AS (
	SELECT
		"weekly_periods",
		"sizes",
		(ROW_NUMBER() OVER (
			PARTITION BY "weekly_periods"
			ORDER BY cardinality("sizes") ASC, "sizes" DESC
		) - 1)::smallint AS "sort_order"
	FROM "existing_patterns"
)
INSERT INTO "session_patterns" ("weekly_periods", "sizes", "sort_order")
SELECT "weekly_periods", "sizes", "sort_order"
FROM "ranked_patterns"
ON CONFLICT ("weekly_periods", "sizes") DO NOTHING;--> statement-breakpoint
UPDATE "teaching_assignments"
SET "session_sizes" = NULL
WHERE "session_sizes" IS NOT NULL;