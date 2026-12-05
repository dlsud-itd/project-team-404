do $$
declare
  fixture_user_id uuid;
  fixture_today date;
  actual_count integer;
  expected record;
begin
  select user_id
    , (now() at time zone profile.timezone)::date
  into fixture_user_id, fixture_today
  from public.tbl_user as profile
  where profile.email = 'harvey@example.com';

  if fixture_user_id is null then
    raise exception 'FAIL: filtering seed user harvey@example.com is missing';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null;

  if actual_count <> 12 then
    raise exception 'FAIL: expected 12 active filtering tasks, found %', actual_count;
  end if;
  raise notice 'PASS: 12 filtering tasks are present';

  select count(distinct task.project_id)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null;

  if actual_count <> 2 then
    raise exception 'FAIL: expected filtering tasks across 2 projects, found %', actual_count;
  end if;
  raise notice 'PASS: filtering tasks span 2 projects';

  for expected in
    select *
    from (values ('low', 4), ('medium', 4), ('high', 4)) as priorities(name, task_count)
  loop
    select count(*)
    into actual_count
    from public.tbl_task as task
    join public.tbl_priority_level as priority
      on priority.priority_id = task.priority_id
    where task.user_id = fixture_user_id
      and task.title like 'Filter fixture %'
      and task.deleted_at is null
      and lower(priority.name) = expected.name;

    if actual_count <> expected.task_count then
      raise exception 'FAIL: expected % % priority tasks, found %',
        expected.task_count, expected.name, actual_count;
    end if;
    raise notice 'PASS: % priority has % tasks', expected.name, actual_count;
  end loop;

  for expected in
    select *
    from (values ('Filtering', 6), ('Review', 6), ('Personal', 6)) as labels(name, task_count)
  loop
    select count(distinct task.task_id)
    into actual_count
    from public.tbl_task as task
    join public.tbl_task_label as task_label on task_label.task_id = task.task_id
    join public.tbl_label as label
      on label.label_id = task_label.label_id
      and label.user_id = fixture_user_id
    where task.user_id = fixture_user_id
      and task.title like 'Filter fixture %'
      and task.deleted_at is null
      and label.name = expected.name;

    if actual_count <> expected.task_count then
      raise exception 'FAIL: expected % tasks with label %, found %',
        expected.task_count, expected.name, actual_count;
    end if;
    raise notice 'PASS: label % has % tasks', expected.name, actual_count;
  end loop;

  select count(*)
  into actual_count
  from (
    select task.task_id
    from public.tbl_task as task
    join public.tbl_task_label as task_label on task_label.task_id = task.task_id
    where task.user_id = fixture_user_id
      and task.title like 'Filter fixture %'
      and task.deleted_at is null
    group by task.task_id
    having count(*) > 1
  ) as multi_labeled_tasks;

  if actual_count = 0 then
    raise exception 'FAIL: no filtering task has multiple labels';
  end if;
  raise notice 'PASS: at least one filtering task has multiple labels';

  select count(*)
  into actual_count
  from public.tbl_project as project
  where project.user_id = fixture_user_id
    and project.name like 'Filtering - %'
    and project.deleted_at is null;

  if actual_count <> 3 then
    raise exception 'FAIL: expected 3 filtering projects, found %', actual_count;
  end if;

  if not exists (
    select 1
    from public.tbl_project as project
    where project.user_id = fixture_user_id
      and project.name = 'Filtering - Client Work'
      and project.is_favorite
      and not project.is_archived
      and project.color = '#3C78D8'
  ) or not exists (
    select 1
    from public.tbl_project as project
    where project.user_id = fixture_user_id
      and project.name = 'Filtering - Archived'
      and not project.is_favorite
      and project.is_archived
      and project.color = '#6B7280'
  ) then
    raise exception 'FAIL: filtering project favorite/archive/color fixtures are incomplete';
  end if;
  raise notice 'PASS: filtering projects cover favorite, archive, and color values';

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.due_date < fixture_today;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no past due dates';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.due_date = fixture_today;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no due dates for today';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.due_date > fixture_today;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no future due dates';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.due_date is null;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no missing due dates';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.scheduled_date is not null;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no scheduled dates';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.scheduled_date is null;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no missing scheduled dates';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.scheduled_date is not null
    and task.due_date is not null;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no start-to-end spans';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.due_date is null;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no missing end dates';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.recurrence <> 'none'::public.task_recurrence;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no recurring tasks';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.recurrence = 'none'::public.task_recurrence;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no non-recurring tasks';
  end if;

  select count(*)
  into actual_count
  from public.tbl_task as task
  where task.user_id = fixture_user_id
    and task.title like 'Filter fixture %'
    and task.deleted_at is null
    and task.is_done;
  if actual_count = 0 then
    raise exception 'FAIL: filtering tasks have no completed tasks';
  end if;
  raise notice 'PASS: filtering tasks cover start date, end date, recurrence, and completion states';
end;
$$;

do $$
begin
  if exists (
    select 1
    from public.tbl_user as profile
    cross join (
      values
        ('todo'::public.task_status_category),
        ('in_progress'::public.task_status_category),
        ('complete'::public.task_status_category)
    ) as categories(category)
    left join public.tbl_task_status as status
      on status.user_id = profile.user_id
      and status.category = categories.category
      and status.is_default
      and status.archived_at is null
    group by profile.user_id, categories.category
    having count(status.status_id) <> 1
  ) then
    raise exception 'FAIL: every user must have one active default status per category';
  end if;

  raise notice 'PASS: every user has an active default status in all three categories';
end;
$$;

select
  'recurring_task_seed_schema' as check_name,
  case
    when not exists (
      select 1
      from public.tbl_task as task
      where task.deleted_at is null
        and task.recurrence <> 'none'::public.task_recurrence
        and (
          task.scheduled_date is null
          or task.due_date is not null
          or task.recurrence_series_id is null
          or task.recurrence_interval < 1
          or (
            task.recurrence in ('daily', 'weekly')
            and task.recurrence_interval <> 1
          )
          or (task.recurrence = 'daily' and cardinality(task.recurrence_days) <> 0)
          or (
            task.recurrence = 'weekly'
            and (
              cardinality(task.recurrence_days) = 0
              or not (task.recurrence_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[])
            )
          )
          or (
            task.recurrence = 'monthly'
            and (
              cardinality(task.recurrence_days) = 0
              or not (
                task.recurrence_days <@ array[
                  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
                  17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
                  31, 32
                ]::smallint[]
              )
              or task.recurrence_anchor_date is null
            )
          )
        )
    )
    and exists (
      select 1
      from public.tbl_task as task
      where task.deleted_at is null
        and task.recurrence = 'monthly'::public.task_recurrence
        and task.recurrence_interval = 1
    )
    and exists (
      select 1
      from public.tbl_task as task
      where task.deleted_at is null
        and task.recurrence = 'monthly'::public.task_recurrence
        and task.recurrence_interval = 2
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'streak_seed_series' as check_name,
  case
    when exists (
      select 1
      from public.tbl_task as task
      join public.tbl_project as project on project.project_id = task.project_id
      join public.tbl_user as profile on profile.user_id = task.user_id
      where profile.email = 'james@example.com'
        and project.name = 'Streak - Daily Review'
        and task.title = 'Streak seed - Daily review'
        and task.recurrence = 'daily'
        and task.recurrence_series_id = '9b9d0e1a-6d7d-4f4d-9f3e-9ebd4fbf1101'::uuid
        and task.deleted_at is null
        and task.archived_at is null
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'streak_seed_completion_history' as check_name,
  case
    when (
      select count(*)
      from public.tbl_task_completion as completion
      join public.tbl_task as task on task.task_id = completion.task_id
      join public.tbl_user as profile on profile.user_id = task.user_id
      where profile.email = 'james@example.com'
        and completion.series_id = '9b9d0e1a-6d7d-4f4d-9f3e-9ebd4fbf1101'::uuid
    ) = 11
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'streak_seed_missed_day_gap' as check_name,
  case
    when (
      select count(*)
      from public.tbl_task_completion as completion
      join public.tbl_task as task on task.task_id = completion.task_id
      join public.tbl_project as project on project.project_id = task.project_id
      join public.tbl_user as profile on profile.user_id = task.user_id
      where profile.email = 'james@example.com'
        and project.name = 'Streak - Daily Review'
        and task.title = 'Streak seed - Daily review'
        and completion.completed_on =
          ((now() at time zone profile.timezone)::date - 5)
    ) = 0
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'streak_seed_no_completion_series' as check_name,
  case
    when exists (
      select 1
      from public.tbl_task as task
      join public.tbl_project as project on project.project_id = task.project_id
      join public.tbl_user as profile on profile.user_id = task.user_id
      where profile.email = 'james@example.com'
        and project.name = 'Streak - Daily Review'
        and task.title = 'Streak seed - No completions'
        and task.recurrence_series_id = '9b9d0e1a-6d7d-4f4d-9f3e-9ebd4fbf1102'::uuid
        and task.deleted_at is null
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'streak_seed_today_open' as check_name,
  case
    when (
      select count(*)
      from public.tbl_task_completion as completion
      join public.tbl_user as profile on profile.user_id = completion.user_id
      where profile.email = 'james@example.com'
        and completion.series_id = '9b9d0e1a-6d7d-4f4d-9f3e-9ebd4fbf1101'::uuid
        and completion.completed_on = (now() at time zone profile.timezone)::date
    ) = 0
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'streak_seed_missed_day_series' as check_name,
  case
    when (
      select count(*)
      from public.tbl_task_completion as completion
      join public.tbl_task as task on task.task_id = completion.task_id
      join public.tbl_user as profile on profile.user_id = task.user_id
      where profile.email = 'james@example.com'
        and task.title = 'Streak seed - Missed day'
        and task.deleted_at is null
        and completion.series_id = '9b9d0e1a-6d7d-4f4d-9f3e-9ebd4fbf1103'::uuid
        and completion.completed_on
          between (now() at time zone profile.timezone)::date - 9
          and (now() at time zone profile.timezone)::date - 3
    ) = 7
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'task_positions_unique_per_project' as check_name,
  case
    when (
      select count(*) = 0
      from (
        select user_id, project_id, position
        from public.tbl_task
        where deleted_at is null
        and archived_at is null
        and project_id is not null
        group by user_id, project_id, position
        having count(*) > 1
      ) as duplicates
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'task_reorder_seed_positions' as check_name,
  case
    when (
      select count(*) = 2
      from (
        select project.project_id
        from public.tbl_project as project
        join public.tbl_task as task on task.project_id = project.project_id
        join public.tbl_user as profile on profile.user_id = project.user_id
        where profile.email = 'james@example.com'
          and project.name in ('Reorder - Project One', 'Reorder - Project Two')
          and project.deleted_at is null
          and task.deleted_at is null
          and task.archived_at is null
        group by project.project_id
        having
          (project.project_id in (
            select project_id
            from public.tbl_project
            where name = 'Reorder - Project One'
          ) and count(*) = 6)
          or
          (project.project_id in (
            select project_id
            from public.tbl_project
            where name = 'Reorder - Project Two'
          ) and count(*) = 3)
      ) as fixture_projects
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'task_reorder_seed_custom_order' as check_name,
  case
    when exists (
      select 1
      from public.tbl_project as project
      join public.tbl_task as task on task.project_id = project.project_id
      join public.tbl_user as profile on profile.user_id = project.user_id
      where profile.email = 'james@example.com'
        and project.name = 'Reorder - Project One'
        and task.title = 'Reorder seed 03'
        and task.position = 3
        and task.deleted_at is null
    )
    and exists (
      select 1
      from public.tbl_project as project
      join public.tbl_task as task on task.project_id = project.project_id
      join public.tbl_user as profile on profile.user_id = project.user_id
      where profile.email = 'james@example.com'
        and project.name = 'Reorder - Project One'
        and task.title = 'Reorder seed 04'
        and task.position = 4
        and task.deleted_at is null
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'task_board_status_seed_columns' as check_name,
  case
    when (
      select count(*) = 8
        and count(*) filter (where task.board_status = 'todo' and not task.is_done) = 3
        and count(*) filter (where task.board_status = 'in_progress' and not task.is_done) = 2
        and count(*) filter (where task.board_status = 'done' and task.is_done) = 3
      from public.tbl_task as task
      join public.tbl_project as project on project.project_id = task.project_id
      join public.tbl_user as profile on profile.user_id = task.user_id
      where profile.email = 'james@example.com'
        and project.name = 'Board Status - Project'
        and task.title like 'Board status seed - %'
        and task.deleted_at is null
        and task.archived_at is null
    )
      then 'PASS'
    else 'FAIL'
  end as result;

do $$
declare
  done_task_id integer;
  todo_task_id integer;
begin
  select task.task_id into strict done_task_id
  from public.tbl_task as task
  join public.tbl_project as project on project.project_id = task.project_id
  join public.tbl_user as profile on profile.user_id = task.user_id
  where profile.email = 'james@example.com'
    and project.name = 'Board Status - Project'
    and task.title = 'Board status seed - Done 01'
    and task.deleted_at is null;

  select task.task_id into strict todo_task_id
  from public.tbl_task as task
  join public.tbl_project as project on project.project_id = task.project_id
  join public.tbl_user as profile on profile.user_id = task.user_id
  where profile.email = 'james@example.com'
    and project.name = 'Board Status - Project'
    and task.title = 'Board status seed - Todo 01'
    and task.deleted_at is null;

  begin
    update public.tbl_task set is_done = false where task_id = done_task_id;
    raise exception 'FAIL: completion changes without board status must be rejected';
  exception when check_violation then
    raise notice 'PASS: completion changes without board status are rejected';
  end;

  begin
    update public.tbl_task
    set board_status = 'done'
    where task_id = todo_task_id;
    raise exception 'FAIL: board status changes without completion must be rejected';
  exception when check_violation then
    raise notice 'PASS: board status changes without completion are rejected';
  end;
end;
$$;

do $$
declare
  harvey_id uuid;
  james_id uuid;
  actual_count integer;
begin
  select user_id into harvey_id
  from public.tbl_user
  where email = 'harvey@example.com';

  select user_id into james_id
  from public.tbl_user
  where email = 'james@example.com';

  if harvey_id is null or james_id is null then
    raise exception 'FAIL: search seed users are missing';
  end if;

  select count(*) into actual_count
  from public.tbl_task
  where user_id = harvey_id
    and title = 'Orbit'
    and deleted_at is null
    and archived_at is null;
  if actual_count <> 1 then
    raise exception 'FAIL: expected one active exact Orbit task, found %', actual_count;
  end if;

  if not exists (
    select 1
    from public.tbl_task
    where user_id = harvey_id
      and title = 'Planning around Orbit'
      and deleted_at is null
      and archived_at is null
  ) then
    raise exception 'FAIL: contains-ranking task fixture is missing';
  end if;

  if not exists (
    select 1
    from public.tbl_task
    where user_id = harvey_id
      and title = 'Quarterly review notes'
      and description ilike '%Orbit%'
      and title not ilike '%Orbit%'
      and deleted_at is null
  ) or not exists (
    select 1
    from public.tbl_project
    where user_id = harvey_id
      and name = 'Weekly Notes'
      and description ilike '%Orbit%'
      and name not ilike '%Orbit%'
      and deleted_at is null
  ) then
    raise exception 'FAIL: task/project description-only search fixtures are missing';
  end if;

  if not exists (
    select 1
    from public.tbl_task
    where user_id = harvey_id
      and title = 'Search fixture - Café run'
      and deleted_at is null
  ) then
    raise exception 'FAIL: accented case-insensitive search fixture is missing';
  end if;

  if not exists (
    select 1
    from public.tbl_task
    where user_id = harvey_id
      and title = 'Literal 50%_done marker'
      and deleted_at is null
  ) or not exists (
    select 1
    from public.tbl_task
    where user_id = harvey_id
      and title = 'Literal \x marker'
      and deleted_at is null
  ) then
    raise exception 'FAIL: literal wildcard/backslash search fixtures are missing';
  end if;

  if not exists (
    select 1
    from public.tbl_task
    where user_id = harvey_id
      and title = 'Deleted Orbit task fixture'
      and deleted_at is not null
  ) or not exists (
    select 1
    from public.tbl_project
    where user_id = harvey_id
      and name = 'Deleted Orbit project fixture'
      and deleted_at is not null
  ) then
    raise exception 'FAIL: soft-deleted search fixtures are missing';
  end if;

  if not exists (
    select 1
    from public.tbl_project as project
    join public.tbl_task as task on task.project_id = project.project_id
    where project.user_id = harvey_id
      and project.name = 'ArchiveNeedle archived project'
      and project.archived_at is not null
      and task.user_id = harvey_id
      and task.title = 'ArchiveNeedle archived task fixture'
      and task.archived_at is not null
      and task.deleted_at is null
  ) or not exists (
    select 1
    from public.tbl_task as task
    join public.tbl_project as project on project.project_id = task.project_id
    where task.user_id = harvey_id
      and task.title = 'Active ArchiveNeedle task in archived project'
      and task.archived_at is null
      and project.is_archived
      and task.deleted_at is null
  ) then
    raise exception 'FAIL: archived search fixtures are incomplete';
  end if;

  if not exists (
    select 1
    from public.tbl_task
    where user_id = james_id
      and title = 'James ArchiveNeedle task fixture'
      and deleted_at is null
  ) then
    raise exception 'FAIL: second-user search fixture is missing';
  end if;

  if not exists (
    select 1
    from public.tbl_task
    where user_id = james_id
      and title = 'James Orbit task fixture'
      and deleted_at is null
  ) then
    raise exception 'FAIL: second-user ownership search fixture is missing';
  end if;

  raise notice 'PASS: search fixtures cover ranking, descriptions, accents, deletion, archives, and ownership';
end;
$$;
select
  'three_defaults_per_user' as check_name,
  case
    when (
      select count(*) = 0
      from (
        select user_id, count(*) as level_count
        from public.tbl_priority_level
        where deleted_at is null
        group by user_id
        having count(*) <> 3
      ) as result
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'exactly_one_default_per_user' as check_name,
  case
    when (
      select count(*) = 0
      from (
        select user_id
        from public.tbl_priority_level
        where deleted_at is null and is_default = true
        group by user_id
        having count(*) <> 1
      ) as result
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'no_task_points_to_other_users_priority' as check_name,
  case
    when (
      select count(*) = 0
      from public.tbl_task as task
      join public.tbl_priority_level as priority_level
        on priority_level.priority_id = task.priority_id
      where task.user_id <> priority_level.user_id
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'label_sort_order_unique_per_user' as check_name,
  case
    when (
      select count(*) = 0
      from (
        select user_id, sort_order
        from public.tbl_label
        group by user_id, sort_order
        having count(*) > 1
      ) as result
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'settings_row_per_user' as check_name,
  case
    when (
      select count(*) = 0
      from (
        select user_id
        from public.tbl_user_setting
        group by user_id
        having count(*) <> 1
      ) as result
    )
      then 'PASS'
    else 'FAIL'
  end as result;

select
  'james_settings_seeded_values' as check_name,
  case
    when (
      select exists (
        select 1
        from public.tbl_user_setting as settings
        join public.tbl_user as user_profile on user_profile.user_id = settings.user_id
        where user_profile.email = 'james@example.com'
          and settings.dashboard_task_limit = 3
          and settings.dashboard_project_limit = 4
          and settings.today_task_limit = 3
          and settings.upcoming_task_limit = 3
          and settings.overdue_task_limit = 3
          and settings.list_task_limit = 50
          and settings.table_task_limit = 50
          and settings.board_task_limit = 20
          and settings.timeline_task_limit = 10
          and settings.font_size = 'large'
          and settings.font_family = 'serif'
          and settings.theme = '{}'::jsonb
          and not settings.theme_saved
          and settings.dashboard_project_sort = 'custom'
          and settings.default_project_id = (
            select project.project_id
            from public.tbl_project as project
            where project.user_id = user_profile.user_id
              and project.is_inbox
              and project.deleted_at is null
            order by project.project_id
            limit 1
          )
      )
    )
      then 'PASS'
    else 'FAIL'
  end as result;

do $$
declare
  actual_count integer;
  expected record;
begin
  for expected in
    select *
    from (values
      ('harvey@example.com', 'tasks', 3),
      ('harvey@example.com', 'projects', 1),
      ('harvey@example.com', 'labels', 1),
      ('james@example.com', 'tasks', 1),
      ('james@example.com', 'projects', 0),
      ('james@example.com', 'labels', 1)
    ) as fixture_counts(email, item_type, expected_count)
  loop
    if expected.item_type = 'tasks' then
      select count(*)
      into actual_count
      from public.tbl_task as task
      join public.tbl_user as profile on profile.user_id = task.user_id
      where profile.email = expected.email
        and task.title like 'Archive fixture %'
        and task.deleted_at is null
        and task.archived_at is not null;
    elsif expected.item_type = 'projects' then
      select count(*)
      into actual_count
      from public.tbl_project as project
      join public.tbl_user as profile on profile.user_id = project.user_id
      where profile.email = expected.email
        and project.name like 'Archive fixture %'
        and project.deleted_at is null
        and project.archived_at is not null;
    else
      select count(*)
      into actual_count
      from public.tbl_label as label
      join public.tbl_user as profile on profile.user_id = label.user_id
      where profile.email = expected.email
        and label.name like 'Archive fixture %'
        and label.archived_at is not null;
    end if;

    if actual_count < expected.expected_count then
      raise exception
        'FAIL: expected at least % archived fixture % for %, found %',
        expected.expected_count, expected.item_type, expected.email, actual_count;
    end if;
    raise notice 'PASS: % archived fixtures for %',
      expected.item_type, expected.email;
  end loop;

  if not exists (
    select 1
    from public.tbl_task as task
    join public.tbl_project as project
      on project.project_id = task.project_id
    join public.tbl_user as profile
      on profile.user_id = task.user_id
    where profile.email = 'harvey@example.com'
      and project.name = 'Filtering - Client Work'
      and not project.is_archived
      and task.title = 'Archive fixture - active task'
      and task.archived_at is null
      and task.deleted_at is null
  ) then
    raise exception 'FAIL: active task archive fixture is missing';
  end if;
  raise notice 'PASS: active task archive fixture is present';

  if not exists (
    select 1
    from public.tbl_label as label
    join public.tbl_user as profile
      on profile.user_id = label.user_id
    where profile.email = 'harvey@example.com'
      and label.name = 'Archive fixture - Active task label'
      and label.archived_at is null
  ) then
    raise exception 'FAIL: active label archive fixture is missing';
  end if;
  raise notice 'PASS: active label archive fixture is present';

  if exists (
    select 1
    from public.tbl_project
    where is_inbox and is_archived
  ) then
    raise exception 'FAIL: an Inbox project is archived';
  end if;
  raise notice 'PASS: no Inbox project is archived';

  if exists (
    select 1
    from public.tbl_project
    where is_archived is distinct from (archived_at is not null)
  ) then
    raise exception 'FAIL: project is_archived and archived_at disagree';
  end if;
  raise notice 'PASS: project archive flags match archived_at';

  if not exists (
    select 1
    from public.tbl_project as project
    join public.tbl_user as profile on profile.user_id = project.user_id
    join public.tbl_task as task on task.project_id = project.project_id
    where profile.email = 'harvey@example.com'
      and project.name = 'Archive fixture - Archived project'
      and project.is_archived
      and task.title = 'Archive fixture - active task in archived project'
      and task.archived_at is null
      and task.deleted_at is null
  ) then
    raise exception 'FAIL: archived project does not contain its active task fixture';
  end if;
  raise notice 'PASS: archived project contains an active task';

  if not exists (
    select 1
    from public.tbl_label as label
    join public.tbl_task_label as task_label on task_label.label_id = label.label_id
    join public.tbl_task as task on task.task_id = task_label.task_id
    join public.tbl_user as profile on profile.user_id = label.user_id
    where profile.email = 'harvey@example.com'
      and label.name = 'Archive fixture - Archived label'
      and label.archived_at is not null
      and task.title = 'Archive fixture - active task in archived project'
      and task.archived_at is null
      and task.deleted_at is null
  ) then
    raise exception 'FAIL: archived label is not attached to its active task fixture';
  end if;
  raise notice 'PASS: archived label remains attached to an active task';

  if not exists (
    select 1
    from public.tbl_task
    where title = 'Archive fixture ArchiveNeedle - labeled task'
      and archived_at is not null
      and deleted_at is null
  ) then
    raise exception 'FAIL: distinctive archived search task fixture is missing';
  end if;
  raise notice 'PASS: distinctive archived search task fixture is present';

  select count(*)
  into actual_count
  from public.tbl_task as task
  join public.tbl_user as profile on profile.user_id = task.user_id
  where profile.email = 'harvey@example.com'
    and task.title like 'Timeline fixture - %'
    and task.deleted_at is null;
  if actual_count <> 7 then
    raise exception 'FAIL: expected 7 active timeline tasks, found %', actual_count;
  end if;

  select count(distinct project.project_id)
  into actual_count
  from public.tbl_task as task
  join public.tbl_project as project on project.project_id = task.project_id
  join public.tbl_user as profile on profile.user_id = task.user_id
  where profile.email = 'harvey@example.com'
    and task.title like 'Timeline fixture - %'
    and task.deleted_at is null;
  if actual_count <> 2 then
    raise exception 'FAIL: timeline tasks must span 2 projects, found %', actual_count;
  end if;
  raise notice 'PASS: timeline fixtures span two projects';

  if not exists (
    select 1
    from public.tbl_task as task
    join public.tbl_user as profile on profile.user_id = task.user_id
    where profile.email = 'harvey@example.com'
      and task.title = 'Timeline fixture - Multi-day'
      and task.scheduled_date = (now() at time zone profile.timezone)::date + 1
      and task.due_date
        = (now() at time zone profile.timezone)::date + 4
      and task.deleted_at is null
  ) or not exists (
    select 1
    from public.tbl_task as task
    join public.tbl_user as profile on profile.user_id = task.user_id
    where profile.email = 'harvey@example.com'
      and task.title = 'Timeline fixture - Single-day'
      and task.scheduled_date is null
      and task.due_date = (now() at time zone profile.timezone)::date + 2
      and task.deleted_at is null
  ) then
    raise exception 'FAIL: timeline multi-day or single-day fixture is incorrect';
  end if;
  raise notice 'PASS: timeline fixtures cover multi-day and due-date-only bars';

  if not exists (
    select 1
    from public.tbl_task as task
    join public.tbl_user as profile on profile.user_id = task.user_id
    where profile.email = 'harvey@example.com'
      and task.title = 'Timeline fixture - Starts before week'
      and task.scheduled_date < (now() at time zone profile.timezone)::date
        - extract(dow from (now() at time zone profile.timezone)::date)::integer
      and task.due_date >=
        (now() at time zone profile.timezone)::date
        - extract(dow from (now() at time zone profile.timezone)::date)::integer
      and task.deleted_at is null
  ) or not exists (
    select 1
    from public.tbl_task as task
    join public.tbl_user as profile on profile.user_id = task.user_id
    where profile.email = 'harvey@example.com'
      and task.title = 'Timeline fixture - Ends after week'
      and task.scheduled_date >= (now() at time zone profile.timezone)::date
        - extract(dow from (now() at time zone profile.timezone)::date)::integer
      and task.due_date >
        (now() at time zone profile.timezone)::date
        - extract(dow from (now() at time zone profile.timezone)::date)::integer + 6
      and task.deleted_at is null
  ) then
    raise exception 'FAIL: timeline week-boundary fixtures are incorrect';
  end if;
  raise notice 'PASS: timeline fixtures cross both week boundaries';

  if not exists (
    select 1 from public.tbl_task as task
    join public.tbl_user as profile on profile.user_id = task.user_id
    where profile.email = 'harvey@example.com'
      and task.title = 'Timeline fixture - Completed'
      and task.is_done
      and task.deleted_at is null
  ) or not exists (
    select 1 from public.tbl_task as task
    join public.tbl_user as profile on profile.user_id = task.user_id
    where profile.email = 'harvey@example.com'
      and task.title = 'Timeline fixture - Overdue'
      and not task.is_done
      and task.due_date
        < (now() at time zone profile.timezone)::date
      and task.deleted_at is null
  ) or not exists (
    select 1 from public.tbl_task as task
    join public.tbl_user as profile on profile.user_id = task.user_id
    where profile.email = 'harvey@example.com'
      and task.title = 'Timeline fixture - Undated'
      and task.scheduled_date is null
      and task.due_date is null
      and task.deleted_at is null
  ) then
    raise exception 'FAIL: timeline completed, overdue, or undated fixture is incorrect';
  end if;
  raise notice 'PASS: timeline fixtures cover completed, overdue, and undated tasks';
end;
$$;

do $$
begin
  if exists (
    with fixture_users(email, min_total_hp) as (
      values
        ('james@example.com', 50),
        ('harvey@example.com', 50),
        ('alex@example.com', 50),
        ('olivia@example.com', 50),
        ('ethan@example.com', 50),
        ('mia@example.com', 50),
        ('rafael@example.com', 50),
        ('grace@example.com', 50),
        ('felix@example.com', 50),
        ('amina@example.com', 50),
        ('priya@example.com', 50),
        ('kenji@example.com', 50),
        ('sofia@example.com', 50),
        ('ava@example.com', 50),
        ('noah@example.com', 50)
    ),
    first_completions as (
      select
        completion.user_id,
        completion.task_id,
        min(completion.completed_on) as completed_on
      from public.tbl_task_completion as completion
      join public.tbl_task as task
        on task.task_id = completion.task_id
        and task.deleted_at is null
        and task.is_done
      group by completion.user_id, completion.task_id
    ),
    daily_points as (
      select
        completion.user_id,
        completion.completed_on,
        least(count(*), 5) as points
      from first_completions as completion
      group by completion.user_id, completion.completed_on
    ),
    total_points as (
      select user_id, sum(points) as points
      from daily_points
      group by user_id
    ),
    today_seed_points as (
      select
        task.user_id,
        count(distinct completion.task_id) as points
      from public.tbl_task_completion as completion
      join public.tbl_task as task
        on task.task_id = completion.task_id
        and task.user_id = completion.user_id
        and task.deleted_at is null
        and task.is_done
      join public.tbl_project as project
        on project.project_id = task.project_id
        and project.user_id = task.user_id
      join public.tbl_user as profile
        on profile.user_id = task.user_id
      where project.name = 'Streak Points - Seed'
        and task.title like 'Streak points seed - Task %'
        and completion.completed_on = (now() at time zone profile.timezone)::date
      group by task.user_id
    )
    select 1
    from fixture_users as fixture
    join public.tbl_user as profile on profile.email = fixture.email
    left join total_points as total on total.user_id = profile.user_id
    left join today_seed_points as today on today.user_id = profile.user_id
    where coalesce(total.points, 0) < fixture.min_total_hp
      or coalesce(today.points, 0) < 3
  ) then
    raise exception 'FAIL: streak points fixtures must provide daily points and pet-stage HP';
  end if;

  raise notice 'PASS: streak points fixtures cover 3/5 daily HP and evolved pet stages';
end;
$$;
