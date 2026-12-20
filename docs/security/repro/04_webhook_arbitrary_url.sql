-- SEC-04: set_project_webhook accepts ANY string; the https://discord.com/api/webhooks/ check exists only in the Next action
-- (lib/actions/lifecycle.ts). Any project creator can call the RPC via PostgREST with an arbitrary URL; the worker later
-- fetch()es it with POST on status change / auto-promotion (lib/discord.ts).
\ir _lib.sql
select pg_temp.mkuser(9030, 0);
set role authenticated; select pg_temp.as_(9030);
select create_project('Webhook repro project','summary for repro','body','webhook-repro','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
select set_project_webhook(:'pid', 'http://169.254.169.254/latest/meta-data/');
select 'VULNERABLE if internal URL echoed' as expect, project_webhook(:'pid') as stored_url;
reset role;
