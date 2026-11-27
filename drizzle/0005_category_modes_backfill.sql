INSERT INTO "assessment_categories" ("name", "default_mode", "sort_order", "is_active", "created_at", "updated_at")
SELECT "source"."name", 'SUMATIF', "source"."sort_order", "source"."is_active", now(), now()
FROM "assessment_categories" AS "source"
WHERE "source"."deleted_at" IS NULL
  AND "source"."default_mode" = 'FORMATIF'
  AND "source"."name" IN ('Praktik', 'Proyek', 'Lainnya')
  AND NOT EXISTS (
    SELECT 1
    FROM "assessment_categories" AS "existing"
    WHERE "existing"."name" = "source"."name"
      AND "existing"."default_mode" = 'SUMATIF'
      AND "existing"."deleted_at" IS NULL
  );
