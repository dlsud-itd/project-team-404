alter table public.tbl_task
  drop constraint if exists tbl_task_recurrence_days_check;

alter table public.tbl_task
  add constraint tbl_task_recurrence_days_check
  check (
    (recurrence = 'weekly' and recurrence_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[])
    or (
      recurrence = 'monthly'
      and recurrence_days <@ array[
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
        17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
        31, 32
      ]::smallint[]
    )
    or (
      coalesce(recurrence::text, 'none') not in ('weekly', 'monthly')
      and cardinality(recurrence_days) = 0
    )
  );
