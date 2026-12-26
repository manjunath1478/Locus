create table if not exists public.study_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 mantra text not null default '', favorite text not null default '', changed bigint not null
);
alter table public.study_preferences enable row level security;
drop policy if exists "Private study preferences" on public.study_preferences;
create policy "Private study preferences" on public.study_preferences for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create table if not exists public.study_shares (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null, content text not null, kind text not null check(kind in ('Roadmap','Cheat sheet')),
 created_at timestamptz not null default now()
);
create index if not exists study_shares_owner on public.study_shares(user_id);
alter table public.study_shares enable row level security;
drop policy if exists "Own study shares" on public.study_shares;
create policy "Own study shares" on public.study_shares for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create or replace function public.read_study_share(token uuid)
returns table(title text,content text,kind text)
language sql stable security definer set search_path='' as $$
 select s.title,s.content,s.kind from public.study_shares s where s.id=token;
$$;
revoke all on function public.read_study_share(uuid) from public;
grant execute on function public.read_study_share(uuid) to anon, authenticated;
