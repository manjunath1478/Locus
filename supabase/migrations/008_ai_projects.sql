create table if not exists public.ai_projects (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 workspace text not null,
 data jsonb not null,
 updated_at timestamptz not null default now()
);
create index if not exists ai_projects_owner on public.ai_projects(user_id,workspace);
alter table public.ai_projects enable row level security;
drop policy if exists "Manage own projects" on public.ai_projects;
create policy "Manage own projects" on public.ai_projects for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter table public.ai_playground_threads add column if not exists project_id uuid references public.ai_projects(id) on delete set null,
add column if not exists excluded_sources text[] default '{}';
alter table public.ai_playground_messages add column if not exists stopped boolean default false,
add column if not exists context_sources text[] default '{}';
