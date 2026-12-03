-- The dashboard's one "tasks per widget" limit becomes one per widget (Today, Upcoming, Overdue),
-- the Table view gets its own limit, and task limits lose their upper caps: only "at least 1".

alter table public.tbl_user_setting
  add column if not exists today_task_limit integer not null default 20,
  add column if not exists upcoming_task_limit integer not null default 20,
  add column if not exists overdue_task_limit integer not null default 20,
  add column if not exists table_task_limit integer not null default 50;

-- Existing accounts keep the limit they chose for the dashboard, now on each widget.
update public.tbl_user_setting
set
  today_task_limit = dashboard_task_limit,
  upcoming_task_limit = dashboard_task_limit,
  overdue_task_limit = dashboard_task_limit
where dashboard_task_limit is distinct from 5;

-- No upper caps on task limits.
alter table public.tbl_user_setting
  drop constraint if exists tbl_user_setting_view_task_limits_check,
  drop constraint if exists tbl_user_setting_dashboard_task_limit_check,
  drop constraint if exists tbl_user_setting_task_limits_check;

alter table public.tbl_user_setting
  alter column dashboard_task_limit type integer,
  alter column list_task_limit type integer,
  alter column board_task_limit type integer,
  alter column timeline_task_limit type integer;

alter table public.tbl_user_setting
  add constraint tbl_user_setting_task_limits_check check (
    dashboard_task_limit >= 1
    and today_task_limit >= 1
    and upcoming_task_limit >= 1
    and overdue_task_limit >= 1
    and list_task_limit >= 1
    and table_task_limit >= 1
    and board_task_limit >= 1
    and timeline_task_limit >= 1
  );
