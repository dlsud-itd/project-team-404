-- HP Pet stages: james earns 12 HP (a baby pet, 10-24 HP) and harvey 30 HP (a teen pet,
-- 25-49 HP). Each HP is a done task with one completion, at most 5 a day (the daily quota),
-- on days 40 and more back so they never touch the streak seed or recent days.
-- Re-running it adds nothing: tasks are matched by title and completions by (task, day).

with fixture_users(email) as (
  values ('james@example.com'), ('harvey@example.com')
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
  'HP Pet - Seed',
  'Done tasks that give the HP Pet its seeded habit points.',
  '#299438',
  false,
  false,
  false,
  40
from fixture_users
join public.tbl_user as profile on profile.email = fixture_users.email
where not exists (
  select 1
  from public.tbl_project as existing
  where existing.user_id = profile.user_id
    and existing.name = 'HP Pet - Seed'
    and existing.deleted_at is null
);

-- One done task per HP: n = 1..12 for james, 1..30 for harvey. Task n was done on day
-- 40 + (n - 1) / 5 back, so each day has 5 at most.
with fixture_users(email, hp) as (
  values ('james@example.com', 12), ('harvey@example.com', 30)
),
fixture_tasks as (
  select
    profile.user_id,
    profile.timezone,
    n,
    (now() at time zone profile.timezone)::date - (40 + (n - 1) / 5) as done_on
  from fixture_users
  join public.tbl_user as profile on profile.email = fixture_users.email
  cross join lateral generate_series(1, fixture_users.hp) as series(n)
)
insert into public.tbl_task (
  user_id,
  project_id,
  status_id,
  title,
  description,
  priority_id,
  position,
  scheduled_date,
  due_date,
  recurrence,
  recurrence_days,
  recurrence_interval,
  board_status,
  is_done,
  done_at
)
select
  fixture.user_id,
  project.project_id,
  (
    select status.status_id
    from public.tbl_task_status as status
    where status.user_id = fixture.user_id
      and status.category = 'complete'
      and status.archived_at is null
    order by status.is_default desc, status.sort_order, status.status_id
    limit 1
  ),
  'HP seed - Task ' || fixture.n,
  'Seeded done task worth 1 HP.',
  priority.priority_id,
  fixture.n,
  fixture.done_on,
  null,
  'none',
  array[]::smallint[],
  1,
  'done',
  true,
  fixture.done_on::timestamp at time zone fixture.timezone + interval '12 hours'
from fixture_tasks as fixture
join public.tbl_project as project
  on project.user_id = fixture.user_id
  and project.name = 'HP Pet - Seed'
  and project.deleted_at is null
join public.tbl_priority_level as priority
  on priority.user_id = fixture.user_id
  and priority.is_default
  and priority.deleted_at is null
where not exists (
  select 1
  from public.tbl_task as existing
  where existing.user_id = fixture.user_id
    and existing.project_id = project.project_id
    and existing.title = 'HP seed - Task ' || fixture.n
    and existing.deleted_at is null
);

-- The completion that earns each task its HP, on the day it was done.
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
join public.tbl_project as project on project.project_id = task.project_id
join public.tbl_user as profile on profile.user_id = task.user_id
where profile.email in ('james@example.com', 'harvey@example.com')
  and project.name = 'HP Pet - Seed'
  and task.title like 'HP seed - Task %'
  and task.deleted_at is null
on conflict (task_id, completed_on) do nothing;
