-- Recent feature sample data:
-- project icons, split dashboard view limits, vacation/days-off, manual sorting,
-- status categories, monthly recurrence, and archived fixture tasks.
-- Re-running this file is additive and updates only rows with fixture titles/names.

update public.tbl_project as project
set
  icon = fixture.icon,
  updated_at = now()
from public.tbl_user as profile
cross join (
  values
    ('Work', 'briefcase'),
    ('Home', 'broom'),
    ('Learning', 'book'),
    ('Client Projects', 'briefcase')
) as fixture(name, icon)
where project.user_id = profile.user_id
  and project.name = fixture.name
  and project.deleted_at is null
  and profile.email in (
    'james@example.com',
    'harvey@example.com',
    'alex@example.com'
  );

insert into public.tbl_project (
  user_id,
  name,
  description,
  color,
  icon,
  is_inbox,
  is_favorite,
  is_archived,
  sort_order
)
select
  profile.user_id,
  'Recent Features - Showcase',
  'Broad fixture coverage for dashboard limits, icons, vacation, statuses, recurrence, and manual sorting.',
  '#DB2777',
  'target',
  false,
  true,
  false,
  99
from public.tbl_user as profile
where profile.email in ('james@example.com', 'harvey@example.com')
  and not exists (
    select 1
    from public.tbl_project as existing
    where existing.user_id = profile.user_id
      and existing.name = 'Recent Features - Showcase'
      and existing.deleted_at is null
  );

update public.tbl_user_setting as settings
set
  today_task_limit = 7,
  upcoming_task_limit = 11,
  overdue_task_limit = 5,
  list_task_limit = 75,
  table_task_limit = 60,
  board_task_limit = 24,
  timeline_task_limit = 14,
  vacation_mode = profile.email = 'james@example.com',
  days_off = case
    when profile.email = 'james@example.com' then array[1, 7]
    when profile.email = 'harvey@example.com' then array[6, 7]
    else array[]::integer[]
  end,
  updated_at = now()
from public.tbl_user as profile
where settings.user_id = profile.user_id
  and profile.email in (
    'james@example.com',
    'harvey@example.com',
    'alex@example.com'
  );

insert into public.tbl_user_vacation_period (
  user_id,
  started_on,
  ended_on
)
select
  profile.user_id,
  (now() at time zone profile.timezone)::date - 2,
  null
from public.tbl_user as profile
where profile.email = 'james@example.com'
  and not exists (
    select 1
    from public.tbl_user_vacation_period as existing
    where existing.user_id = profile.user_id
      and existing.ended_on is null
  );

insert into public.tbl_user_vacation_period (
  user_id,
  started_on,
  ended_on
)
select
  profile.user_id,
  (now() at time zone profile.timezone)::date - 20,
  (now() at time zone profile.timezone)::date - 15
from public.tbl_user as profile
where profile.email = 'harvey@example.com'
  and not exists (
    select 1
    from public.tbl_user_vacation_period as existing
    where existing.user_id = profile.user_id
      and existing.started_on = (now() at time zone profile.timezone)::date - 20
  );

with fixture_users(email) as (
  values ('james@example.com'), ('harvey@example.com')
),
fixture_tasks(task_number) as (
  select task_number
  from generate_series(1, 12) as series(task_number)
),
resolved_tasks as (
  select
    profile.user_id,
    profile.timezone,
    project.project_id,
    priority.priority_id,
    fixture.task_number,
    'Recent feature seed - ' ||
      upper(substr(profile.username, 1, 1)) || substr(profile.username, 2) ||
      ' ' || lpad(fixture.task_number::text, 2, '0') as title,
    case fixture.task_number % 4
      when 0 then 'Monthly or status-fixture task with archived/manual-position coverage.'
      when 1 then 'Today-facing task for dashboard widget and table limit verification.'
      when 2 then 'Upcoming task with an explicit project icon and timeline date.'
      else 'Overdue task fixture for board/status workflow verification.'
    end as description,
    case
      when fixture.task_number % 3 = 0 then 'done'
      when fixture.task_number % 3 = 1 then 'in_progress'
      else 'todo'
    end as board_status,
    case
      when fixture.task_number % 6 = 0 then 'monthly'
      when fixture.task_number % 6 = 1 then 'daily'
      when fixture.task_number % 6 = 2 then 'weekly'
      else 'none'
    end as recurrence
  from fixture_users
  join public.tbl_user as profile on profile.email = fixture_users.email
  join public.tbl_project as project
    on project.user_id = profile.user_id
    and project.name = 'Recent Features - Showcase'
    and project.deleted_at is null
  join public.tbl_priority_level as priority
    on priority.user_id = profile.user_id
    and priority.is_default
    and priority.deleted_at is null
  cross join fixture_tasks as fixture
)
insert into public.tbl_task (
  user_id,
  project_id,
  status_id,
  title,
  description,
  priority_id,
  position,
  manual_position,
  scheduled_date,
  due_date,
  recurrence,
  recurrence_days,
  recurrence_interval,
  recurrence_anchor_date,
  board_status,
  is_done,
  done_at,
  archived_at
)
select
  fixture.user_id,
  fixture.project_id,
  status.status_id,
  fixture.title,
  fixture.description,
  fixture.priority_id,
  fixture.task_number,
  fixture.task_number,
  case
    when fixture.recurrence = 'none'
      then (now() at time zone fixture.timezone)::date + (fixture.task_number - 7)
    else (now() at time zone fixture.timezone)::date
  end,
  case
    when fixture.recurrence = 'none'
      then (now() at time zone fixture.timezone)::date + (fixture.task_number - 5)
    else null
  end,
  fixture.recurrence::public.task_recurrence,
  case fixture.recurrence
    when 'weekly' then
      array[extract(dow from (now() at time zone fixture.timezone)::date)::smallint]
    when 'monthly' then array[1, 15, 32]::smallint[]
    else array[]::smallint[]
  end,
  1,
  case fixture.recurrence
    when 'monthly' then date_trunc('month', now() at time zone fixture.timezone)::date
    else null
  end,
  fixture.board_status::public.task_board_status,
  fixture.board_status = 'done',
  case
    when fixture.board_status = 'done'
      then now()
    else null
  end,
  case
    when fixture.task_number = 12
      then now()
    else null
  end
from resolved_tasks as fixture
join public.tbl_task_status as status
  on status.user_id = fixture.user_id
  and status.category = (
    case fixture.board_status
      when 'in_progress' then 'in_progress'
      when 'done' then 'complete'
      else 'todo'
    end
  )::public.task_status_category
  and status.archived_at is null
  and status.is_default
where not exists (
  select 1
  from public.tbl_task as existing
  where existing.user_id = fixture.user_id
    and existing.project_id = fixture.project_id
    and existing.title = fixture.title
    and existing.deleted_at is null
);

with fixture_users(email) as (
  values ('james@example.com'), ('harvey@example.com')
),
fixture_tasks(task_number) as (
  select task_number
  from generate_series(1, 12) as series(task_number)
),
resolved_tasks as (
  select
    profile.user_id,
    project.project_id,
    profile.timezone,
    fixture.task_number,
    'Recent feature seed - ' ||
      upper(substr(profile.username, 1, 1)) || substr(profile.username, 2) ||
      ' ' || lpad(fixture.task_number::text, 2, '0') as title,
    case
      when fixture.task_number % 3 = 0 then 'done'
      when fixture.task_number % 3 = 1 then 'in_progress'
      else 'todo'
    end as board_status,
    case
      when fixture.task_number % 6 = 0 then 'monthly'
      when fixture.task_number % 6 = 1 then 'daily'
      when fixture.task_number % 6 = 2 then 'weekly'
      else 'none'
    end as recurrence
  from fixture_users
  join public.tbl_user as profile on profile.email = fixture_users.email
  join public.tbl_project as project
    on project.user_id = profile.user_id
    and project.name = 'Recent Features - Showcase'
    and project.deleted_at is null
  cross join fixture_tasks as fixture
)
update public.tbl_task as task
set
  status_id = status.status_id,
  position = fixture.task_number,
  manual_position = fixture.task_number,
  board_status = fixture.board_status::public.task_board_status,
  is_done = fixture.board_status = 'done',
  done_at = case
    when fixture.board_status = 'done'
      then coalesce(task.done_at, now())
    else null
  end,
  recurrence = fixture.recurrence::public.task_recurrence,
  recurrence_days = case fixture.recurrence
    when 'weekly' then
      array[extract(dow from (now() at time zone fixture.timezone)::date)::smallint]
    when 'monthly' then array[1, 15, 32]::smallint[]
    else array[]::smallint[]
  end,
  recurrence_interval = 1,
  recurrence_anchor_date = case fixture.recurrence
    when 'monthly' then date_trunc('month', now() at time zone fixture.timezone)::date
    else null
  end,
  archived_at = case when fixture.task_number = 12 then coalesce(task.archived_at, now()) else null end,
  deleted_at = null,
  updated_at = now()
from resolved_tasks as fixture
join public.tbl_task_status as status
  on status.user_id = fixture.user_id
  and status.category = (
    case fixture.board_status
      when 'in_progress' then 'in_progress'
      when 'done' then 'complete'
      else 'todo'
    end
  )::public.task_status_category
  and status.archived_at is null
  and status.is_default
where task.user_id = fixture.user_id
  and task.project_id = fixture.project_id
  and task.title = fixture.title
  and task.deleted_at is null;
