alter table public.plans
  add column required_study_minutes integer not null default 0
    check (required_study_minutes >= 0),
  add column scheduled_study_minutes integer not null default 0
    check (scheduled_study_minutes >= 0),
  add column available_study_minutes integer not null default 0
    check (available_study_minutes >= 0),
  add column shortfall_minutes integer not null default 0
    check (shortfall_minutes >= 0),
  add column planning_warnings text[] not null default '{}';
