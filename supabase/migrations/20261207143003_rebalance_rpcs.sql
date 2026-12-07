create function public.replace_incomplete_plan_schedule(
  p_plan_id uuid,
  p_user_id uuid,
  p_start_date date,
  p_tasks jsonb,
  p_required_study_minutes integer,
  p_scheduled_study_minutes integer,
  p_available_study_minutes integer,
  p_shortfall_minutes integer,
  p_warnings text[],
  p_summary text,
  p_details jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan_exam_date date;
begin
  if auth.role() <> 'service_role' and auth.uid() is distinct from p_user_id then
    raise exception 'Not authorized to rebalance this plan';
  end if;

  if jsonb_typeof(p_tasks) is distinct from 'array' then
    raise exception 'Tasks must be provided as a JSON array';
  end if;
  if jsonb_array_length(p_tasks) > 20000 then
    raise exception 'A rebalance cannot create more than 20000 tasks';
  end if;
  if p_required_study_minutes < 0
    or p_scheduled_study_minutes < 0
    or p_available_study_minutes < 0
    or p_shortfall_minutes < 0 then
    raise exception 'Study plan metrics cannot be negative';
  end if;
  if char_length(p_summary) not between 1 and 500 then
    raise exception 'A changelog summary is required';
  end if;

  select exam_date
    into plan_exam_date
    from public.plans
    where id = p_plan_id
      and user_id = p_user_id
      and status = 'active'
    for update;
  if not found then
    raise exception 'Active study plan not found';
  end if;

  if exists (
    select 1
      from jsonb_array_elements(p_tasks) as task(item)
      where jsonb_typeof(task.item) is distinct from 'object'
        or char_length(btrim(coalesce(task.item ->> 'title', ''))) not between 1 and 240
        or coalesce(task.item ->> 'task_type', '') not in ('study', 'spaced_revision', 'final_revision')
        or coalesce(task.item ->> 'minutes', '') !~ '^[0-9]+$'
        or (task.item ->> 'minutes')::integer not between 1 and 1440
        or coalesce(task.item ->> 'scheduled_date', '') !~ '^\d{4}-\d{2}-\d{2}$'
        or (task.item ->> 'scheduled_date')::date < p_start_date
        or (task.item ->> 'scheduled_date')::date >= plan_exam_date
  ) then
    raise exception 'Generated task data is invalid';
  end if;

  delete from public.plan_tasks as task
    where task.plan_id = p_plan_id
      and task.user_id = p_user_id
      and not exists (
        select 1
          from public.task_completions as completion
          where completion.task_id = task.id
            and completion.is_complete
      );

  insert into public.plan_tasks (
    user_id,
    plan_id,
    topic_id,
    scheduled_date,
    title,
    minutes,
    task_type,
    sort_order
  )
  select
    p_user_id,
    p_plan_id,
    nullif(task.item ->> 'topic_id', '')::uuid,
    (task.item ->> 'scheduled_date')::date,
    task.item ->> 'title',
    (task.item ->> 'minutes')::integer,
    task.item ->> 'task_type',
    task.position::integer - 1
  from jsonb_array_elements(p_tasks) with ordinality as task(item, position);

  update public.plans
    set required_study_minutes = p_required_study_minutes,
        scheduled_study_minutes = p_scheduled_study_minutes,
        available_study_minutes = p_available_study_minutes,
        shortfall_minutes = p_shortfall_minutes,
        planning_warnings = p_warnings,
        updated_at = now()
    where id = p_plan_id
      and user_id = p_user_id;

  insert into public.plan_change_log (user_id, plan_id, summary, details)
    values (p_user_id, p_plan_id, p_summary, p_details);
end;
$$;

revoke all on function public.replace_incomplete_plan_schedule(
  uuid, uuid, date, jsonb, integer, integer, integer, integer, text[], text, jsonb
) from public;
grant execute on function public.replace_incomplete_plan_schedule(
  uuid, uuid, date, jsonb, integer, integer, integer, integer, text[], text, jsonb
) to authenticated, service_role;

create function public.list_plans_with_missed_tasks(p_limit integer default 20)
returns table (plan_id uuid, user_id uuid, local_today date)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() <> 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_limit < 1 or p_limit > 50 then
    raise exception 'Limit must be between 1 and 50';
  end if;

  return query
    select
      plan.id,
      plan.user_id,
      (timezone(coalesce(nullif(profile.timezone, ''), 'UTC'), now()))::date
    from public.plans as plan
    join public.profiles as profile on profile.id = plan.user_id
    where plan.status = 'active'
      and exists (
        select 1
          from public.plan_tasks as task
          left join public.task_completions as completion
            on completion.task_id = task.id
          where task.plan_id = plan.id
            and task.user_id = plan.user_id
            and task.scheduled_date <
              (timezone(coalesce(nullif(profile.timezone, ''), 'UTC'), now()))::date
            and not coalesce(completion.is_complete, false)
      )
    order by plan.updated_at asc
    limit p_limit;
end;
$$;

revoke all on function public.list_plans_with_missed_tasks(integer) from public;
grant execute on function public.list_plans_with_missed_tasks(integer) to service_role;
