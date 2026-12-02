do $$
begin
  create type public.task_status_category as enum ('todo', 'in_progress', 'complete');
exception
  when duplicate_object then null;
end $$;

alter table public.tbl_task_status
  add column if not exists category public.task_status_category not null default 'todo',
  add column if not exists is_default boolean not null default false;

insert into public.tbl_task_status (user_id, name, category, is_default, sort_order)
select users.user_id, defaults.name, defaults.category, true, defaults.sort_order
from public.tbl_user as users
cross join (
  values
    ('Not started', 'todo'::public.task_status_category, 0),
    ('In progress', 'in_progress'::public.task_status_category, 1),
    ('Done', 'complete'::public.task_status_category, 2)
) as defaults(name, category, sort_order)
on conflict (user_id, name) do update
set category = excluded.category,
    is_default = true,
    archived_at = null;

create unique index if not exists tbl_task_status_user_category_default_key
  on public.tbl_task_status (user_id, category)
  where is_default = true;

update public.tbl_task as tasks
set status_id = statuses.status_id
from public.tbl_task_status as statuses
where statuses.user_id = tasks.user_id
  and statuses.is_default = true
  and statuses.category = case tasks.board_status::text
    when 'in_progress' then 'in_progress'::public.task_status_category
    when 'done' then 'complete'::public.task_status_category
    else 'todo'::public.task_status_category
  end
  and tasks.status_id is null;
