drop schema if exists tt cascade;
create schema tt; grant usage on schema tt to public;
create table tt.results(id serial primary key, section text, name text, pass boolean, detail text);
grant all on tt.results to public; grant usage on all sequences in schema tt to public;
create table tt.vars(k text primary key, v text); grant all on tt.vars to public;
create function tt.sec(s text) returns void language sql as $$ insert into tt.vars values ('section', s) on conflict (k) do update set v = excluded.v $$;
create function tt.as_user(n int) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', case when n=0 then '' else '00000000-0000-4000-8000-'||lpad(n::text,12,'0') end, false); end $$;
create function tt.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
create function tt.check(nm text, cond boolean, detail text default null) returns void language sql as
$$ insert into tt.results(section,name,pass,detail) values ((select v from tt.vars where k='section'), nm, coalesce(cond,false), detail) $$;
-- run q in the current role; pass if SQLSTATE equals expect ('OK' = no error)
create function tt.err(nm text, q text, expect text) returns void language plpgsql as $$
declare st text := 'OK'; msg text := '';
begin
  begin execute q; exception when others then st := sqlstate; msg := sqlerrm; end;
  insert into tt.results(section,name,pass,detail) values ((select v from tt.vars where k='section'), nm, st = expect, 'got '||st||' '||left(msg,90)||' expected '||expect);
end $$;
create function tt.rows(q text) returns bigint language plpgsql as $$
declare n bigint; begin execute q; get diagnostics n = row_count; return n; end $$;
create function tt.val(q text) returns text language plpgsql as $$
declare r text; begin execute q into r; return r; end $$;
grant execute on all functions in schema tt to public;
create function tt.set(k text, v text) returns text language sql as $$ insert into tt.vars values (k, v) on conflict (k) do update set v = excluded.v returning v $$;
create function tt.get(k text) returns text language sql as $$ select v from tt.vars where tt.vars.k = $1 $$;
grant execute on all functions in schema tt to public;
create function tt.set(k text, v uuid) returns text language sql as $$ select tt.set(k, v::text) $$;
grant execute on all functions in schema tt to public;
