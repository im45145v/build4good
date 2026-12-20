-- SEC-04: set_project_webhook used to accept ANY string. FIXED in 0015: RPC + CHECK constraint accept only
-- https://discord(app).com/api/webhooks/<id>/<token>; lib/discord.ts also sets allowed_mentions {parse: []}.
\ir _lib.sql
select pg_temp.mkuser(9030, 0);
set role authenticated; select pg_temp.as_(9030);
select create_project('Webhook repro project','summary for repro','body','webhook-repro','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
select 'internal URL' as note, pg_temp.errcode($q$select set_project_webhook('$q$ || :'pid' || $q$', 'http://169.254.169.254/latest/meta-data/')$q$) as result;
select 'look-alike host' as note, pg_temp.errcode($q$select set_project_webhook('$q$ || :'pid' || $q$', 'https://discord.com.evil.example/api/webhooks/1/x')$q$) as result;
select 'valid discord URL' as note, pg_temp.errcode($q$select set_project_webhook('$q$ || :'pid' || $q$', 'https://discord.com/api/webhooks/123/abc-DEF_1')$q$) as result;
reset role;
select pg_temp.verdict('SEC-04',
  (select discord_webhook_url = 'https://discord.com/api/webhooks/123/abc-DEF_1' from projects where id = :'pid')
  and pg_temp.errcode($q$update projects set discord_webhook_url = 'http://evil.example/x' where id = '$q$ || :'pid' || $q$'$q$) like '23514%',
  'only discord webhook URLs are storable (RPC and CHECK constraint)');
