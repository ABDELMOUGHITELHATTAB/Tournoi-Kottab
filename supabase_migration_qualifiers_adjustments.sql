-- Migration: manual group qualifiers and team standing deductions
-- Safe additive migration: does not alter or delete existing tournament data.

create table if not exists public.tournament_group_qualifiers (
  group_id text primary key references public.groups(id) on delete cascade,
  first_team_id uuid not null references public.teams(id) on delete restrict,
  second_team_id uuid not null references public.teams(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint tournament_group_qualifiers_distinct_teams check (first_team_id <> second_team_id)
);

create table if not exists public.team_standing_adjustments (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  goals_deduction integer not null default 0 check (goals_deduction >= 0),
  points_deduction integer not null default 0 check (points_deduction >= 0),
  reason text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint team_standing_adjustments_nonzero check (goals_deduction > 0 or points_deduction > 0)
);

alter table public.tournament_group_qualifiers enable row level security;
alter table public.team_standing_adjustments enable row level security;

drop policy if exists "Public read tournament qualifiers" on public.tournament_group_qualifiers;
create policy "Public read tournament qualifiers" on public.tournament_group_qualifiers
  for select to anon, authenticated using (true);
drop policy if exists "Staff manage tournament qualifiers" on public.tournament_group_qualifiers;
create policy "Staff manage tournament qualifiers" on public.tournament_group_qualifiers
  for all to authenticated
  using (public.has_tournament_role(array['admin','editor']))
  with check (public.has_tournament_role(array['admin','editor']));

drop policy if exists "Public read team standing adjustments" on public.team_standing_adjustments;
create policy "Public read team standing adjustments" on public.team_standing_adjustments
  for select to anon, authenticated using (true);
drop policy if exists "Staff create team standing adjustments" on public.team_standing_adjustments;
create policy "Staff create team standing adjustments" on public.team_standing_adjustments
  for insert to authenticated with check (public.has_tournament_role(array['admin','editor']));
drop policy if exists "Admin delete team standing adjustments" on public.team_standing_adjustments;
create policy "Admin delete team standing adjustments" on public.team_standing_adjustments
  for delete to authenticated using (public.has_tournament_role(array['admin']));

grant select on public.tournament_group_qualifiers, public.team_standing_adjustments to anon, authenticated;
grant insert, update on public.tournament_group_qualifiers to authenticated;
grant insert on public.team_standing_adjustments to authenticated;
grant delete on public.team_standing_adjustments to authenticated;
