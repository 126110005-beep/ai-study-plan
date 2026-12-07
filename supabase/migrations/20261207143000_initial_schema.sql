create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  subject text not null check (char_length(subject) between 1 and 160),
  start_date date not null,
  exam_date date not null,
  daily_hours numeric(4, 2) not null check (daily_hours > 0 and daily_hours <= 24),
  days_off smallint[] not null default '{}'::smallint[]
    check (days_off <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  status text not null default 'draft'
    check (status in ('draft', 'active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (exam_date >= start_date),
  unique (id, user_id)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null,
  document_type text not null check (document_type in ('syllabus', 'past_paper')),
  storage_path text not null unique,
  original_name text not null,
  mime_type text not null check (mime_type = 'application/pdf'),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  extracted_text text,
  extraction_status text not null default 'pending'
    check (extraction_status in ('pending', 'extracted', 'needs_text', 'failed')),
  created_at timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete cascade,
  unique (id, plan_id, user_id)
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null,
  unit_title text not null default '',
  name text not null check (char_length(name) between 1 and 200),
  difficulty smallint not null check (difficulty between 1 and 5),
  estimated_hours numeric(6, 2) not null check (estimated_hours > 0 and estimated_hours <= 1000),
  frequency_count integer not null default 0 check (frequency_count >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete cascade,
  unique (id, plan_id, user_id)
);

create table public.plan_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null,
  topic_id uuid,
  scheduled_date date not null,
  title text not null check (char_length(title) between 1 and 240),
  minutes integer not null check (minutes between 1 and 1440),
  task_type text not null default 'study'
    check (task_type in ('study', 'spaced_revision', 'final_revision')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete cascade,
  foreign key (topic_id, plan_id, user_id)
    references public.topics (id, plan_id, user_id) on delete set null (topic_id),
  unique (id, plan_id, user_id)
);

create table public.task_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null,
  task_id uuid not null,
  is_complete boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((is_complete and completed_at is not null) or (not is_complete and completed_at is null)),
  foreign key (task_id, plan_id, user_id)
    references public.plan_tasks (id, plan_id, user_id) on delete cascade,
  unique (task_id)
);

create table public.reminders (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  local_time time not null default '09:00',
  timezone text not null default 'UTC',
  last_sent_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.plan_change_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null,
  summary text not null check (char_length(summary) between 1 and 500),
  details jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete cascade
);

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,
  request_count integer not null check (request_count between 1 and 20),
  primary key (user_id, usage_date)
);

create index plans_user_id_idx on public.plans (user_id);
create index documents_user_id_idx on public.documents (user_id);
create index documents_plan_id_idx on public.documents (plan_id);
create index topics_user_id_idx on public.topics (user_id);
create index topics_plan_id_idx on public.topics (plan_id);
create index plan_tasks_user_id_idx on public.plan_tasks (user_id);
create index plan_tasks_plan_date_idx on public.plan_tasks (plan_id, scheduled_date);
create index plan_tasks_topic_id_idx on public.plan_tasks (topic_id);
create index task_completions_user_id_idx on public.task_completions (user_id);
create index task_completions_plan_id_idx on public.task_completions (plan_id);
create index plan_change_log_user_id_idx on public.plan_change_log (user_id);
create index plan_change_log_plan_id_idx on public.plan_change_log (plan_id);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    )
  );
  insert into public.reminders (user_id) values (new.id);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create function public.consume_ai_request()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_allowed boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  insert into public.ai_usage as usage (user_id, usage_date, request_count)
  values (auth.uid(), (now() at time zone 'utc')::date, 1)
  on conflict (user_id, usage_date)
  do update set request_count = usage.request_count + 1
    where usage.request_count < 20
  returning true into request_allowed;

  return coalesce(request_allowed, false);
end;
$$;

revoke all on function public.consume_ai_request() from public;
grant execute on function public.consume_ai_request() to authenticated;
revoke all on table public.ai_usage from anon, authenticated;

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.documents enable row level security;
alter table public.topics enable row level security;
alter table public.plan_tasks enable row level security;
alter table public.task_completions enable row level security;
alter table public.reminders enable row level security;
alter table public.plan_change_log enable row level security;
alter table public.ai_usage enable row level security;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.plans to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select, insert, update, delete on public.topics to authenticated;
grant select, insert, update, delete on public.plan_tasks to authenticated;
grant select, insert, update, delete on public.task_completions to authenticated;
grant select, insert, update, delete on public.reminders to authenticated;
grant select, insert on public.plan_change_log to authenticated;

create policy "Users manage their own profile"
  on public.profiles for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Users manage their own plans"
  on public.plans for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage their own documents"
  on public.documents for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage their own topics"
  on public.topics for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage their own plan tasks"
  on public.plan_tasks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage their own task completions"
  on public.task_completions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users manage their own reminders"
  on public.reminders for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users read their own plan changelog"
  on public.plan_change_log for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users add their own plan changelog entries"
  on public.plan_change_log for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users read their own AI usage counters"
  on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'study-documents',
  'study-documents',
  false,
  5242880,
  array['application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['application/pdf'];

create policy "Users read their own study documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'study-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users upload their own study documents"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'study-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users delete their own study documents"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'study-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
