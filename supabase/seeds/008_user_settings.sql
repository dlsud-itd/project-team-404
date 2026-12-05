insert into public.tbl_user_setting (
  user_id,
  dashboard_task_limit,
  dashboard_project_limit,
  font_size,
  font_family,
  theme,
  theme_saved,
  default_project_id,
  dashboard_project_sort,
  today_task_limit,
  upcoming_task_limit,
  overdue_task_limit,
  list_task_limit,
  table_task_limit,
  board_task_limit,
  timeline_task_limit
)
select
  user_profile.user_id,
  3,
  4,
  'large',
  'serif',
  '{}'::jsonb,
  false,
  (
    select project.project_id
    from public.tbl_project as project
    where project.user_id = user_profile.user_id
      and project.is_inbox
      and project.deleted_at is null
    order by project.project_id
    limit 1
  ),
  'custom',
  3,
  3,
  3,
  50,
  50,
  20,
  10
from public.tbl_user as user_profile
where user_profile.email = 'james@example.com'
on conflict (user_id) do update
set
  dashboard_task_limit = excluded.dashboard_task_limit,
  dashboard_project_limit = excluded.dashboard_project_limit,
  font_size = excluded.font_size,
  font_family = excluded.font_family,
  theme = excluded.theme,
  theme_saved = excluded.theme_saved,
  default_project_id = excluded.default_project_id,
  dashboard_project_sort = excluded.dashboard_project_sort,
  today_task_limit = excluded.today_task_limit,
  upcoming_task_limit = excluded.upcoming_task_limit,
  overdue_task_limit = excluded.overdue_task_limit,
  list_task_limit = excluded.list_task_limit,
  table_task_limit = excluded.table_task_limit,
  board_task_limit = excluded.board_task_limit,
  timeline_task_limit = excluded.timeline_task_limit,
  updated_at = now();

insert into public.tbl_user_setting (
  user_id,
  dashboard_task_limit,
  dashboard_project_limit,
  font_size,
  font_family,
  theme,
  theme_saved,
  default_project_id,
  dashboard_project_sort,
  today_task_limit,
  upcoming_task_limit,
  overdue_task_limit,
  list_task_limit,
  table_task_limit,
  board_task_limit,
  timeline_task_limit
)
select
  user_profile.user_id,
  5,
  5,
  'medium',
  'system',
  '{}'::jsonb,
  false,
  (
    select project.project_id
    from public.tbl_project as project
    where project.user_id = user_profile.user_id
      and project.is_inbox
      and project.deleted_at is null
    order by project.project_id
    limit 1
  ),
  'custom',
  5,
  5,
  5,
  50,
  50,
  20,
  10
from public.tbl_user as user_profile
where user_profile.email = 'harvey@example.com'
on conflict (user_id) do update
set
  dashboard_task_limit = excluded.dashboard_task_limit,
  dashboard_project_limit = excluded.dashboard_project_limit,
  font_size = excluded.font_size,
  font_family = excluded.font_family,
  theme = excluded.theme,
  theme_saved = excluded.theme_saved,
  default_project_id = excluded.default_project_id,
  dashboard_project_sort = excluded.dashboard_project_sort,
  today_task_limit = excluded.today_task_limit,
  upcoming_task_limit = excluded.upcoming_task_limit,
  overdue_task_limit = excluded.overdue_task_limit,
  list_task_limit = excluded.list_task_limit,
  table_task_limit = excluded.table_task_limit,
  board_task_limit = excluded.board_task_limit,
  timeline_task_limit = excluded.timeline_task_limit,
  updated_at = now();
