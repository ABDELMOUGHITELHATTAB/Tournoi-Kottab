-- Enable quarterfinal as a valid match stage in existing tournament databases.
-- Run once in Supabase Dashboard > SQL Editor.
alter table public.matches
  drop constraint if exists matches_stage_check;

alter table public.matches
  add constraint matches_stage_check
  check (stage in ('groups', 'quarterfinal', 'semifinal', 'final'));
