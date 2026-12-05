alter table public.tbl_task
  add column if not exists recurrence_interval smallint not null default 1,
  add column if not exists recurrence_anchor_date date;

update public.tbl_task as task
set recurrence_days = mapped.days
from (
  select
    source.task_id,
    array_agg(distinct mapped_day::smallint order by mapped_day::smallint) as days
  from public.tbl_task as source
    cross join lateral unnest(source.recurrence_days) as existing_day(day)
    cross join lateral (
      select case
        when existing_day.day = 32 then 32
        when existing_day.day <= 8 then 1
        when existing_day.day <= 22 then 15
        else 32
      end as mapped_day
    ) as mapped
  where source.recurrence = 'monthly'
  group by source.task_id
) as mapped
where task.task_id = mapped.task_id;

update public.tbl_task
set recurrence_days = array[]::smallint[]
where coalesce(recurrence::text, 'none') not in ('weekly', 'monthly')
  and cardinality(recurrence_days) > 0;

alter table public.tbl_task
  drop constraint if exists tbl_task_recurrence_days_check;

alter table public.tbl_task
  add constraint tbl_task_recurrence_days_check
  check (
    (recurrence = 'weekly' and recurrence_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[])
    or (recurrence = 'monthly' and recurrence_days <@ array[1, 15, 32]::smallint[])
    or (
      coalesce(recurrence::text, 'none') not in ('weekly', 'monthly')
      and cardinality(recurrence_days) = 0
    )
  );

update public.tbl_task as task
set deleted_at = current_timestamp
where task.recurrence_series_id is not null
  and task.recurrence <> 'none'
  and task.is_done = false
  and task.deleted_at is null
  and task.archived_at is null
  and task.task_id not in (
    select distinct on (recurrence_series_id) task_id
    from public.tbl_task
    where recurrence_series_id is not null
      and recurrence <> 'none'
      and is_done = false
      and deleted_at is null
      and archived_at is null
    order by recurrence_series_id, scheduled_date nulls last, task_id
  );
