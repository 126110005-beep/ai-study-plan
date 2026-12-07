create function public.update_user_settings(
  p_display_name text,
  p_timezone text,
  p_reminders_enabled boolean,
  p_reminder_time time
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if char_length(btrim(p_display_name)) not between 1 and 100 then
    raise exception 'Display name must be between 1 and 100 characters';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_timezone
  ) then
    raise exception 'Choose a valid timezone';
  end if;

  update public.profiles
    set display_name = btrim(p_display_name),
        timezone = p_timezone,
        updated_at = now()
    where id = auth.uid();
  if not found then
    raise exception 'Profile not found';
  end if;

  insert into public.reminders (user_id, enabled, local_time, timezone, updated_at)
    values (auth.uid(), p_reminders_enabled, p_reminder_time, p_timezone, now())
    on conflict (user_id) do update
      set enabled = excluded.enabled,
          local_time = excluded.local_time,
          timezone = excluded.timezone,
          updated_at = now();
end;
$$;

revoke all on function public.update_user_settings(text, text, boolean, time) from public;
grant execute on function public.update_user_settings(text, text, boolean, time) to authenticated;

create table public.storage_cleanup_queue (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

alter table public.storage_cleanup_queue enable row level security;
revoke all on table public.storage_cleanup_queue from public, anon, authenticated;
grant select, insert, delete on public.storage_cleanup_queue to service_role;
create index storage_cleanup_queue_created_at_idx
  on public.storage_cleanup_queue (created_at);

create policy "Service role manages storage cleanup queue"
  on public.storage_cleanup_queue for all to service_role
  using (true)
  with check (true);

create function public.enqueue_document_storage_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.storage_cleanup_queue (storage_path)
    values (old.storage_path)
    on conflict (storage_path) do nothing;
  return old;
end;
$$;

revoke all on function public.enqueue_document_storage_cleanup() from public;

create trigger queue_document_storage_cleanup
  after delete on public.documents
  for each row execute procedure public.enqueue_document_storage_cleanup();
