-- 0013 (proposed): member interests for onboarding ("what excites you?").
--
-- Depends on 0005. Re-runnable. The allowed topic slugs mirror INTEREST_TOPICS in
-- lib/people/profile.ts (tests/people.test.ts fails if the two drift apart).
-- No new tables: only a bounded text[] column on public.users, written by the
-- owner through the existing UPDATE grant model (explicit column grants).

alter table public.users
  add column if not exists interests text[] not null default '{}';

alter table public.users
  drop constraint if exists users_interests_ok,
  add constraint users_interests_ok check (public.text_array_subset(interests,
    array['health','mental-health','education','climate','housing','food','civic-tech',
          'accessibility','disaster-response','open-data','animals','transport','energy','arts-culture'], 6));

grant select (interests) on public.users to anon, authenticated;
grant update (interests) on public.users to authenticated;
