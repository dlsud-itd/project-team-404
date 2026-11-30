with expected_projects(
  name,
  color,
  is_favorite,
  is_archived,
  archived_at,
  sort_order
) as (
  values
    ('Filtering - Client Work', '#3C78D8', true, false, null::timestamptz, 10),
    ('Filtering - Personal', '#8B5CF6', false, false, null::timestamptz, 11),
    (
      'Filtering - Archived',
      '#6B7280',
      false,
      true,
      now() - interval '4 days',
      12
    )
)
insert into public.tbl_project (
  user_id,
  name,
  color,
  is_inbox,
  is_favorite,
  is_archived,
  archived_at,
  sort_order
)
select
  profile.user_id,
  expected.name,
  expected.color,
  false,
  expected.is_favorite,
  expected.is_archived,
  expected.archived_at,
  expected.sort_order
from expected_projects as expected
join public.tbl_user as profile on profile.email = 'harvey@example.com'
where not exists (
  select 1
  from public.tbl_project as existing
  where existing.user_id = profile.user_id
    and existing.name = expected.name
    and existing.deleted_at is null
);

insert into public.tbl_label (user_id, name, color)
select
  profile.user_id,
  expected.name,
  expected.color
from (
  values
    ('Filtering', '#2563EB'),
    ('Review', '#D97706'),
    ('Personal', '#16A34A')
) as expected(name, color)
join public.tbl_user as profile on profile.email = 'harvey@example.com'
on conflict (user_id, name) do nothing;

with task_fixtures(
  project_name,
  title,
  description,
  priority_name,
  due_day_offset,
  scheduled_day_offset,
  recurrence,
  is_done
) as (
  values
    ('Filtering - Client Work', 'Filter fixture 01: overdue low', 'Overdue task with multiple labels.', 'low', -5, -4, 'none', false),
    ('Filtering - Client Work', 'Filter fixture 02: due today medium', 'Task due today that started yesterday.', 'medium', 0, -1, 'none', false),
    ('Filtering - Client Work', 'Filter fixture 03: future high', 'Upcoming task that starts today.', 'high', 3, 0, 'none', false),
    ('Filtering - Client Work', 'Filter fixture 04: no date low', 'Completed task with no due date.', 'low', null, null, 'none', true),
    ('Filtering - Client Work', 'Filter fixture 05: past medium', 'Past task with multiple labels.', 'medium', -1, 1, 'none', false),
    ('Filtering - Client Work', 'Filter fixture 06: future high', 'Completed task that ends next week.', 'high', 7, 3, 'none', true),
    ('Filtering - Personal', 'Filter fixture 07: due today low', 'Personal task due today.', 'low', 0, null, 'none', false),
    ('Filtering - Personal', 'Filter fixture 08: no date medium', 'Recurring task without a due date.', 'medium', null, -2, 'weekly', false),
    ('Filtering - Personal', 'Filter fixture 09: overdue high', 'Completed task with an overdue due date.', 'high', -7, 5, 'none', true),
    ('Filtering - Personal', 'Filter fixture 10: future low', 'Personal task due in the future.', 'low', 5, 2, 'none', false),
    ('Filtering - Personal', 'Filter fixture 11: past medium', 'Past task with multiple labels.', 'medium', -2, null, 'none', false),
    ('Filtering - Personal', 'Filter fixture 12: no date high', 'Recurring task without a due date.', 'high', null, 7, 'monthly', false)
)
insert into public.tbl_task (
  user_id,
  project_id,
  title,
  description,
  priority_id,
  scheduled_date,
  due_date,
  recurrence,
  recurrence_days,
  recurrence_interval,
  recurrence_anchor_date,
  recurrence_series_id,
  is_done,
  board_status,
  done_at
)
select
  profile.user_id,
  project.project_id,
  fixture.title,
  fixture.description,
  priority.priority_id,
  (now() at time zone profile.timezone)::date + fixture.scheduled_day_offset,
  case
    when fixture.recurrence = 'none'
      then (now() at time zone profile.timezone)::date + fixture.due_day_offset
    else null
  end,
  fixture.recurrence::public.task_recurrence,
  case fixture.recurrence
    when 'weekly' then array[
      extract(
        dow from (now() at time zone profile.timezone)::date + fixture.scheduled_day_offset
      )::smallint
    ]
    when 'monthly' then array[1, 15, 32]::smallint[]
    else array[]::smallint[]
  end,
  case when fixture.recurrence = 'monthly' then 2 else 1 end,
  case
    when fixture.recurrence = 'monthly' then date_trunc(
      'month',
      (now() at time zone profile.timezone)::date
    )::date
    else null
  end,
  case
    when fixture.recurrence <> 'none' and not fixture.is_done
      then md5(profile.user_id::text || ':' || fixture.title)::uuid
    else null
  end,
  fixture.is_done,
  case when fixture.is_done then 'done'::public.task_board_status
       else 'todo'::public.task_board_status end,
  case when fixture.is_done then now() else null end
from task_fixtures as fixture
join public.tbl_user as profile on profile.email = 'harvey@example.com'
join public.tbl_project as project
  on project.user_id = profile.user_id
  and project.name = fixture.project_name
  and project.deleted_at is null
join public.tbl_priority_level as priority
  on priority.user_id = profile.user_id
  and lower(priority.name) = fixture.priority_name
where not exists (
  select 1
  from public.tbl_task as existing
  where existing.user_id = profile.user_id
    and existing.project_id = project.project_id
    and existing.title = fixture.title
    and existing.deleted_at is null
);

with task_schedule_fixtures(
  title,
  due_day_offset,
  scheduled_day_offset,
  recurrence,
  is_done
) as (
  values
    ('Filter fixture 01: overdue low', -5, -4, 'none', false),
    ('Filter fixture 02: due today medium', 0, -1, 'none', false),
    ('Filter fixture 03: future high', 3, 0, 'none', false),
    ('Filter fixture 04: no date low', null, null, 'none', true),
    ('Filter fixture 05: past medium', -1, 1, 'none', false),
    ('Filter fixture 06: future high', 7, 3, 'none', true),
    ('Filter fixture 07: due today low', 0, null, 'none', false),
    ('Filter fixture 08: no date medium', null, -2, 'weekly', false),
    ('Filter fixture 09: overdue high', -7, 5, 'none', true),
    ('Filter fixture 10: future low', 5, 2, 'none', false),
    ('Filter fixture 11: past medium', -2, null, 'none', true),
    ('Filter fixture 12: no date high', null, 7, 'monthly', false)
)
update public.tbl_task as task
set
  scheduled_date = (now() at time zone profile.timezone)::date + fixture.scheduled_day_offset,
  due_date = case
    when fixture.recurrence = 'none'
      then (now() at time zone profile.timezone)::date + fixture.due_day_offset
    else null
  end,
  recurrence = fixture.recurrence::public.task_recurrence,
  recurrence_days = case fixture.recurrence
    when 'weekly' then array[
      extract(
        dow from (now() at time zone profile.timezone)::date + fixture.scheduled_day_offset
      )::smallint
    ]
    when 'monthly' then array[1, 15, 32]::smallint[]
    else array[]::smallint[]
  end,
  recurrence_interval = case when fixture.recurrence = 'monthly' then 2 else 1 end,
  recurrence_anchor_date = case
    when fixture.recurrence = 'monthly' then date_trunc(
      'month',
      (now() at time zone profile.timezone)::date
    )::date
    else null
  end,
  recurrence_series_id = case
    when fixture.recurrence <> 'none' and not fixture.is_done
      then md5(profile.user_id::text || ':' || fixture.title)::uuid
    else null
  end,
  is_done = fixture.is_done,
  board_status = case
    when fixture.is_done then 'done'::public.task_board_status
    else 'todo'::public.task_board_status
  end,
  done_at = case when fixture.is_done then coalesce(task.done_at, now()) else null end
from task_schedule_fixtures as fixture
join public.tbl_user as profile on profile.email = 'harvey@example.com'
where task.user_id = profile.user_id
  and task.title = fixture.title
  and task.deleted_at is null;

with task_label_fixtures(title, label_name) as (
  values
    ('Filter fixture 01: overdue low', 'Filtering'),
    ('Filter fixture 01: overdue low', 'Review'),
    ('Filter fixture 02: due today medium', 'Filtering'),
    ('Filter fixture 03: future high', 'Review'),
    ('Filter fixture 04: no date low', 'Personal'),
    ('Filter fixture 05: past medium', 'Filtering'),
    ('Filter fixture 05: past medium', 'Personal'),
    ('Filter fixture 06: future high', 'Review'),
    ('Filter fixture 06: future high', 'Personal'),
    ('Filter fixture 07: due today low', 'Filtering'),
    ('Filter fixture 08: no date medium', 'Personal'),
    ('Filter fixture 09: overdue high', 'Filtering'),
    ('Filter fixture 09: overdue high', 'Review'),
    ('Filter fixture 10: future low', 'Review'),
    ('Filter fixture 11: past medium', 'Filtering'),
    ('Filter fixture 11: past medium', 'Personal'),
    ('Filter fixture 12: no date high', 'Personal'),
    ('Filter fixture 12: no date high', 'Review')
)
insert into public.tbl_task_label (task_id, label_id)
select task.task_id, label.label_id
from task_label_fixtures as fixture
join public.tbl_user as profile on profile.email = 'harvey@example.com'
join public.tbl_task as task
  on task.user_id = profile.user_id
  and task.title = fixture.title
  and task.deleted_at is null
join public.tbl_label as label
  on label.user_id = profile.user_id
  and label.name = fixture.label_name
on conflict (task_id, label_id) do nothing;
