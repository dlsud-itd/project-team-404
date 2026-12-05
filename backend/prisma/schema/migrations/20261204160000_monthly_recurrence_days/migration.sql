ALTER TABLE "tbl_task"
  DROP CONSTRAINT IF EXISTS "tbl_task_recurrence_days_check";

ALTER TABLE "tbl_task"
  ADD CONSTRAINT "tbl_task_recurrence_days_check"
  CHECK (
    ("recurrence" = 'weekly' AND "recurrence_days" <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::SMALLINT[])
    OR (
      "recurrence" = 'monthly'
      AND "recurrence_days" <@ ARRAY[
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
        17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
        31, 32
      ]::SMALLINT[]
    )
    OR (
      COALESCE("recurrence"::TEXT, 'none') NOT IN ('weekly', 'monthly')
      AND CARDINALITY("recurrence_days") = 0
    )
  );
