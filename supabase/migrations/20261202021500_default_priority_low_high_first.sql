-- New accounts start with High on top (sort_order 1), Medium second (2),
-- and Low third (3) as the default priority (is_default = true).
create or replace function public.create_default_priorities(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Clear any existing default and shift sort_order out of the way so re-running
  -- this function on an existing user never collides on (user_id, sort_order).
  update public.tbl_priority_level
  set
    is_default = false,
    sort_order = sort_order + 1000000
  where user_id = p_user_id
    and deleted_at is null
    and lower(name) in ('high', 'medium', 'low');

  update public.tbl_priority_level
  set is_default = false
  where user_id = p_user_id
    and deleted_at is null;

  insert into public.tbl_priority_level (user_id, name, color, sort_order, is_default)
  values
    (p_user_id, 'High', '#DC2626', 1, false),
    (p_user_id, 'Medium', '#F59E0B', 2, false),
    (p_user_id, 'Low', '#7C3AED', 3, true)
  on conflict (user_id, lower(name)) where deleted_at is null
  do update set
    color = excluded.color,
    sort_order = excluded.sort_order,
    is_default = excluded.is_default,
    updated_at = now();
end;
$$;
