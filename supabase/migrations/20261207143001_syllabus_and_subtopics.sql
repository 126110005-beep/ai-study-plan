alter table public.plans
  add column syllabus_text text not null default '';

alter table public.topics
  add column subtopics text[] not null default '{}';
