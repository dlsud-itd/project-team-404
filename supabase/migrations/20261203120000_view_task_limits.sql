-- How many tasks the List, Board (per column) and Timeline views show before "Show more".
alter table public.tbl_user_setting
  add column if not exists list_task_limit smallint not null default 50,
  add column if not exists board_task_limit smallint not null default 20,
  add column if not exists timeline_task_limit smallint not null default 10;

alter table public.tbl_user_setting
  drop constraint if exists tbl_user_setting_view_task_limits_check;

alter table public.tbl_user_setting
  add constraint tbl_user_setting_view_task_limits_check check (
    list_task_limit between 1 and 200
    and board_task_limit between 1 and 200
    and timeline_task_limit between 1 and 200
  );
