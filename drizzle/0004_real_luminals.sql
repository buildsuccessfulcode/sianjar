DROP INDEX "assessment_categories_name_unique";--> statement-breakpoint
INSERT INTO "assessment_categories" ("name", "default_mode", "sort_order", "is_active", "created_at", "updated_at")
SELECT "assessment_categories"."name", 'SUMATIF', "assessment_categories"."sort_order", "assessment_categories"."is_active", now(), now()
FROM "assessment_categories"
WHERE "assessment_categories"."default_mode" IS NULL
  AND "assessment_categories"."deleted_at" IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "assessment_categories" AS "existing"
    WHERE "existing"."name" = "assessment_categories"."name"
      AND "existing"."default_mode" = 'SUMATIF'
      AND "existing"."deleted_at" IS NULL
  );--> statement-breakpoint
UPDATE "assessment_categories" SET "default_mode" = 'FORMATIF', "updated_at" = now() WHERE "default_mode" IS NULL;--> statement-breakpoint
ALTER TABLE "assessment_categories" ALTER COLUMN "default_mode" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_categories_name_mode_unique" ON "assessment_categories" USING btree ("name","default_mode") WHERE "assessment_categories"."deleted_at" IS NULL;
