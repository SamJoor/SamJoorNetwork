-- Anti-cheat migration (Nov 30 2026). Run once in the Supabase SQL editor.
-- Safe to run more than once, and safe to run before or after deploying.

-- One egg leaderboard entry per name per egg (case-insensitive).
-- First remove existing duplicates, keeping the earliest entry.
delete from egg_events a
using egg_events b
where a.egg_id = b.egg_id
  and lower(a.name) = lower(b.name)
  and (a.created_at, a.id) > (b.created_at, b.id);

create unique index if not exists egg_events_egg_name_unique
  on egg_events (egg_id, lower(name));
