ALTER TABLE "tbl_task"
ADD COLUMN "recurrence_interval" SMALLINT NOT NULL DEFAULT 1,
ADD COLUMN "recurrence_anchor_date" DATE;

UPDATE "tbl_task" AS task
SET "recurrence_days" = mapped.days
FROM (
  SELECT
    source."task_id",
    ARRAY_AGG(DISTINCT mapped_day::SMALLINT ORDER BY mapped_day::SMALLINT) AS days
  FROM "tbl_task" AS source
    CROSS JOIN LATERAL UNNEST(source."recurrence_days") AS existing_day(day)
    CROSS JOIN LATERAL (
      SELECT CASE
        WHEN existing_day.day = 32 THEN 32
        WHEN existing_day.day <= 8 THEN 1
        WHEN existing_day.day <= 22 THEN 15
        ELSE 32
      END AS mapped_day
    ) AS mapped
  WHERE source."recurrence" = 'monthly'
  GROUP BY source."task_id"
) AS mapped
WHERE task.task_id = mapped.task_id;

UPDATE "tbl_task" AS task
SET "deleted_at" = CURRENT_TIMESTAMP
WHERE task."recurrence_series_id" IS NOT NULL
  AND task."recurrence" <> 'none'
  AND task."is_done" = FALSE
  AND task."deleted_at" IS NULL
  AND task."archived_at" IS NULL
  AND task."task_id" NOT IN (
    SELECT DISTINCT ON ("recurrence_series_id") "task_id"
    FROM "tbl_task"
    WHERE "recurrence_series_id" IS NOT NULL
      AND "recurrence" <> 'none'
      AND "is_done" = FALSE
      AND "deleted_at" IS NULL
      AND "archived_at" IS NULL
    ORDER BY "recurrence_series_id", "scheduled_date" NULLS LAST, "task_id"
  );
