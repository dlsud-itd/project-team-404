with expected_statuses(name, category, sort_order) as (
  values
    ('Not started', 'todo'::public.task_status_category, 0),
    ('In progress', 'in_progress'::public.task_status_category, 1),
    ('Done', 'complete'::public.task_status_category, 2)
)
update public.tbl_task_status as status
set
  is_default = true,
  archived_at = null,
  sort_order = expected_statuses.sort_order,
  updated_at = now()
from public.tbl_user as profile
cross join expected_statuses
where status.user_id = profile.user_id
  and status.name = expected_statuses.name
  and status.category = expected_statuses.category
  and not exists (
    select 1
    from public.tbl_task_status as existing_default
    where existing_default.user_id = profile.user_id
      and existing_default.category = expected_statuses.category
      and existing_default.is_default
      and existing_default.archived_at is null
      and existing_default.status_id <> status.status_id
  );

with expected_statuses(name, category, sort_order) as (
  values
    ('Not started', 'todo'::public.task_status_category, 0),
    ('In progress', 'in_progress'::public.task_status_category, 1),
    ('Done', 'complete'::public.task_status_category, 2)
)
insert into public.tbl_task_status (
  user_id,
  name,
  category,
  is_default,
  sort_order
)
select
  profile.user_id,
  expected_statuses.name,
  expected_statuses.category,
  true,
  expected_statuses.sort_order
from public.tbl_user as profile
cross join expected_statuses
where not exists (
  select 1
  from public.tbl_task_status as existing_default
  where existing_default.user_id = profile.user_id
    and existing_default.category = expected_statuses.category
    and existing_default.is_default
    and existing_default.archived_at is null
)
and not exists (
  select 1
  from public.tbl_task_status as existing_name
  where existing_name.user_id = profile.user_id
    and existing_name.name = expected_statuses.name
);
