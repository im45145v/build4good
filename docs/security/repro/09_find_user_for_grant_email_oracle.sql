-- SEC-09: find_user_for_grant(email) is executable by anyone who has created one project. It confirms whether an email is
-- registered and returns the account id, display name and GitHub username (30 lookups/hour/account, accounts are free).
\ir _lib.sql
select pg_temp.mkuser(9080, 0);
set role authenticated; select pg_temp.as_(9080);
select create_project('Oracle repro','summary for repro','body','oracle-repro','{}'::text[],null,null,'{}'::text[]);
select 'VULNERABLE: registered email -> id+name' as expect, * from find_user_for_grant('ada@build4good.local');
select 'unregistered email -> 0 rows' as expect, * from find_user_for_grant('nobody@nowhere.example');
reset role;
