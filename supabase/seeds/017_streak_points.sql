-- Seed 3 of the 5 daily HP for every demo user and enough accumulated HP to show
-- each pet stage. James and Harvey get 3 additional HP on top of 015_hp_pet.sql.
-- Re-running replaces these fixtures' completion dates relative to each user's today.

with fixture_users(email) as (
  values
    ('james@example.com'),
    ('harvey@example.com'),
    ('alex@example.com'),
    ('olivia@example.com'),
    ('ethan@example.com'),
    ('mia@example.com'),
    ('rafael@example.com'),
    ('grace@example.com'),
    ('felix@example.com'),
    ('amina@example.com'),
    ('priya@example.com'),
    ('kenji@example.com'),
    ('sofia@example.com'),
    ('ava@example.com'),
    ('noah@example.com')
)
insert into public.tbl_project (
  user_id,
  name,
  description,
  color,
  is_inbox,
  is_favorite,
  is_archived,
  sort_order
)
select
  profile.user_id,
  'Streak Points - Seed',
  'Completed tasks for accumulated HP and pet growth fixtures.',
  '#7C3AED',
  false,
  false,
  false,
  41
from fixture_users
join public.tbl_user as profile on profile.email = fixture_users.email
where not exists (
  select 1
  from public.tbl_project as existing
  where existing.user_id = profile.user_id
    and existing.name = 'Streak Points - Seed'
    and existing.deleted_at is null
);

with fixture_users(email, total_hp) as (
  values
    ('james@example.com', 3),
    ('harvey@example.com', 3),
    ('alex@example.com', 25),
    ('olivia@example.com', 30),
    ('ethan@example.com', 50),
    ('mia@example.com', 25),
    ('rafael@example.com', 30),
    ('grace@example.com', 50),
    ('felix@example.com', 25),
    ('amina@example.com', 30),
    ('priya@example.com', 50),
    ('kenji@example.com', 25),
    ('sofia@example.com', 30),
    ('ava@example.com', 50),
    ('noah@example.com', 25)
),
fixture_tasks as (
  select
    profile.user_id,
    profile.timezone,
    project.project_id,
    priority.priority_id,
    status.status_id,
    series.task_number,
    'Streak points seed - Task ' || lpad(series.task_number::text, 2, '0') as title,
    (now() at time zone profile.timezone)::date
      - case
        when series.task_number <= 3 then 0
        else 40 + ((series.task_number - 4) / 5)
      end as completed_on
  from fixture_users
  join public.tbl_user as profile on profile.email = fixture_users.email
  join public.tbl_project as project
    on project.user_id = profile.user_id
    and project.name = 'Streak Points - Seed'
    and project.deleted_at is null
  join public.tbl_priority_level as priority
    on priority.user_id = profile.user_id
    and priority.is_default
    and priority.deleted_at is null
  join public.tbl_task_status as status
    on status.user_id = profile.user_id
    and status.category = 'complete'::public.task_status_category
    and status.is_default
    and status.archived_at is null
  cross join lateral generate_series(1, fixture_users.total_hp) as series(task_number)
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
  is_done,
  board_status,
  done_at,
  archived_at,
  deleted_at
)
select
  fixture.user_id,
  fixture.project_id,
  fixture.status_id,
  fixture.title,
  'Completed sample task that contributes one accumulated HP.',
  fixture.priority_id,
  fixture.task_number,
  fixture.task_number,
  fixture.completed_on,
  null,
  'none',
  array[]::smallint[],
  1,
  true,
  'done',
  fixture.completed_on::timestamp at time zone fixture.timezone + interval '12 hours',
  null,
  null
from fixture_tasks as fixture
where not exists (
  select 1
  from public.tbl_task as existing
  where existing.user_id = fixture.user_id
    and existing.project_id = fixture.project_id
    and existing.title = fixture.title
    and existing.deleted_at is null
);

with fixture_users(email, total_hp) as (
  values
    ('james@example.com', 3),
    ('harvey@example.com', 3),
    ('alex@example.com', 25),
    ('olivia@example.com', 30),
    ('ethan@example.com', 50),
    ('mia@example.com', 25),
    ('rafael@example.com', 30),
    ('grace@example.com', 50),
    ('felix@example.com', 25),
    ('amina@example.com', 30),
    ('priya@example.com', 50),
    ('kenji@example.com', 25),
    ('sofia@example.com', 30),
    ('ava@example.com', 50),
    ('noah@example.com', 25)
),
fixture_tasks as (
  select
    profile.user_id,
    profile.timezone,
    project.project_id,
    priority.priority_id,
    status.status_id,
    series.task_number,
    'Streak points seed - Task ' || lpad(series.task_number::text, 2, '0') as title,
    (now() at time zone profile.timezone)::date
      - case
        when series.task_number <= 3 then 0
        else 40 + ((series.task_number - 4) / 5)
      end as completed_on
  from fixture_users
  join public.tbl_user as profile on profile.email = fixture_users.email
  join public.tbl_project as project
    on project.user_id = profile.user_id
    and project.name = 'Streak Points - Seed'
    and project.deleted_at is null
  join public.tbl_priority_level as priority
    on priority.user_id = profile.user_id
    and priority.is_default
    and priority.deleted_at is null
  join public.tbl_task_status as status
    on status.user_id = profile.user_id
    and status.category = 'complete'::public.task_status_category
    and status.is_default
    and status.archived_at is null
  cross join lateral generate_series(1, fixture_users.total_hp) as series(task_number)
)
update public.tbl_task as task
set
  status_id = fixture.status_id,
  description = 'Completed sample task that contributes one accumulated HP.',
  priority_id = fixture.priority_id,
  position = fixture.task_number,
  manual_position = fixture.task_number,
  scheduled_date = fixture.completed_on,
  due_date = null,
  recurrence = 'none',
  recurrence_days = array[]::smallint[],
  recurrence_interval = 1,
  is_done = true,
  board_status = 'done',
  done_at = fixture.completed_on::timestamp at time zone fixture.timezone
    + interval '12 hours',
  archived_at = null,
  deleted_at = null,
  updated_at = now()
from fixture_tasks as fixture
where task.user_id = fixture.user_id
  and task.project_id = fixture.project_id
  and task.title = fixture.title;

delete from public.tbl_task_completion as completion
using public.tbl_task as task,
      public.tbl_project as project
where completion.task_id = task.task_id
  and task.project_id = project.project_id
  and task.user_id = project.user_id
  and project.name = 'Streak Points - Seed'
  and task.title like 'Streak points seed - Task %';

insert into public.tbl_task_completion (
  task_id,
  user_id,
  series_id,
  completed_on,
  completed_at
)
select
  task.task_id,
  task.user_id,
  null,
  task.scheduled_date,
  task.done_at
from public.tbl_task as task
join public.tbl_project as project
  on project.project_id = task.project_id
  and project.user_id = task.user_id
where project.name = 'Streak Points - Seed'
  and task.title like 'Streak points seed - Task %'
  and task.deleted_at is null
  and task.is_done
on conflict (task_id, completed_on) do update
set
  series_id = excluded.series_id,
  completed_at = excluded.completed_at;
