ALTER TABLE "tbl_task"
  ADD COLUMN "manual_position" INTEGER NOT NULL DEFAULT 0;

WITH ranked_tasks AS (
  SELECT
    task."task_id",
    ROW_NUMBER() OVER (
      PARTITION BY task."user_id"
      ORDER BY
        COALESCE(project."sort_order", -1),
        task."position",
        task."created_at",
        task."task_id"
    )::INTEGER AS manual_position
  FROM "tbl_task" AS task
  LEFT JOIN "tbl_project" AS project ON project."project_id" = task."project_id"
)
UPDATE "tbl_task" AS task
SET "manual_position" = ranked_tasks.manual_position
FROM ranked_tasks
WHERE task."task_id" = ranked_tasks."task_id";
