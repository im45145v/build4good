-- SEC-09: find_user_for_grant(email) was an email/account oracle. FIXED in 0015: it is GitHub-username only and needs
-- trust >= 1; email lookup lives only inside invite_to_project, which answers identically for known and unknown addresses.
\ir _lib.sql
select pg_temp.mkuser(9080, 0), pg_temp.mkuser(9081, 1);
select pg_temp.promote(9081);
set role authenticated; select pg_temp.as_(9080);
select create_project('Oracle repro','summary for repro','body','oracle-repro','{}'::text[],null,null,'{}'::text[]) as slug \gset
select id as pid from projects where slug = :'slug' \gset
select pg_temp.errcode($q$select * from find_user_for_grant('ada@build4good.local')$q$) as lookup \gset
select pg_temp.errcode($q$select invite_to_project('$q$ || :'pid' || $q$','ada@build4good.local')$q$) as t0 \gset
select 'trust-0: email lookup / invite-by-email' as note, :'lookup' as lookup, :'t0' as invite;
select pg_temp.as_(9081);
select create_project('Oracle repro 2','summary for repro','body','oracle-repro-2','{}'::text[],null,null,'{}'::text[]) as slug2 \gset
select id as pid2 from projects where slug = :'slug2' \gset
select pg_temp.errcode($q$select invite_to_project('$q$ || :'pid2' || $q$','ada@build4good.local')$q$) as known_email \gset
select pg_temp.errcode($q$select invite_to_project('$q$ || :'pid2' || $q$','nobody@nowhere.example')$q$) as unknown_email \gset
select 'established manager: known vs unknown email' as note, :'known_email' as known, :'unknown_email' as unknown;
reset role;
select pg_temp.verdict('SEC-09a', :'lookup' like '%not_established_yet%'
  and not exists (select 1 from project_invitations where project_id=:'pid'),
  'trust-0 cannot look up accounts; email-based invites from trust-0 are silently ignored');
select pg_temp.verdict('SEC-09b', :'known_email' = :'unknown_email', 'invite_to_project answers identically (OK, no row data) for known and unknown emails');
