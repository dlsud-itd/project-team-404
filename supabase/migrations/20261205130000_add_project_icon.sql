-- A project's icon: the id of one of the app's built-in project icons (e.g. 'hash', 'book').
-- Null means the project has no chosen icon and shows the default one.
-- Safe to run again: databases that applied it under its earlier version keep their icons.
alter table public.tbl_project
  add column if not exists icon varchar(32);

alter table public.tbl_project
  drop constraint if exists tbl_project_icon_format_check;

alter table public.tbl_project
  add constraint tbl_project_icon_format_check
  check (icon is null or icon ~ '^[a-z0-9-]{1,32}$');
