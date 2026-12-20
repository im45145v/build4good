-- Shared helpers for the repro scripts. Run with:
--   su postgres -c "psql -p 5432 -d sec_audit -v ON_ERROR_STOP=0 -f docs/security/repro/NN_name.sql"
-- Prereq: DB with migrations 0001..0015 + supabase/seed.sql applied on the stub schema
-- (docs/architecture/tests/stub.sql). Seed users 00..01 admin 'ada', 02 'grace' (moderator), 03 'linus'.
\set VERBOSITY terse
-- act as user N (0 = anon). Combine with `set role authenticated|anon`.
create or replace function pg_temp.as_(n int) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', case when n=0 then '' else '00000000-0000-4000-8000-'||lpad(n::text,12,'0') end, false); end $$;
create or replace function pg_temp.uid(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
-- create a throwaway account; trust=0 => brand new, trust=1 => 40 days old with headline + one skill (the real way to get level 1)
create or replace function pg_temp.mkuser(n int, trust int default 0) returns void language plpgsql as $$
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token,
    email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token,
    raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at)
  values (pg_temp.uid(n), '00000000-0000-0000-0000-000000000000','authenticated','authenticated','sec'||n||'@repro.local','',now(),'','','','','','','','',
    '{"provider":"email"}', jsonb_build_object('name','Repro '||n), false, now(), now()) on conflict do nothing;
  if trust >= 1 then
    update public.users set created_at = now() - interval '40 days', headline = 'consultant' where id = pg_temp.uid(n);
    insert into public.member_skills(user_id, skill_id, level) select pg_temp.uid(n), id, 2 from public.skills order by id limit 1 on conflict do nothing;
  end if;
end $$;

-- run a statement, return 'OK' or '<sqlstate>:<message>' (lets a repro assert that something is rejected)
create or replace function pg_temp.errcode(q text) returns text language plpgsql as $$
begin execute q; return 'OK'; exception when others then return sqlstate || ':' || sqlerrm; end $$;
-- simulate an account that has legitimately reached trust level 1 (>= 3 posts, >= 7 days old); superuser only
create or replace function pg_temp.promote(n int) returns void language plpgsql as $$
begin
  update public.users set created_at = now() - interval '40 days', post_count = 5 where id = pg_temp.uid(n);   -- may recompute to 0 ...
  update public.users set trust_level = 1 where id = pg_temp.uid(n);                                           -- ... so set the level last
end $$;
-- print a machine-readable verdict line collected by run_all.sh
create or replace function pg_temp.verdict(id text, pass boolean, detail text default '') returns text language sql as $$
  select 'RESULT|' || id || '|' || case when pass then 'PASS' else 'FAIL' end || '|' || detail $$;
