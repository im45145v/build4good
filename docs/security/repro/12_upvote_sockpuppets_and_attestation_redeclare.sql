-- SEC-16: three brand-new accounts used to auto-promote an idea (and muted accounts could vote). SEC-17: an admin-revoked
-- attestation could be deleted and re-declared. FIXED in 0015.
\ir _lib.sql
select pg_temp.mkuser(9110,0), pg_temp.mkuser(9111,0), pg_temp.mkuser(9112,0), pg_temp.mkuser(9113,1);
select pg_temp.promote(9113);
select id as pid from projects where status='idea' and hidden_at is null limit 1 \gset
insert into user_sanctions(user_id,kind,reason,created_by) values (pg_temp.uid(9112),'mute','x',pg_temp.uid(3));
set role authenticated;
select pg_temp.as_(9110); select * from toggle_upvote(:'pid');
select pg_temp.as_(9111); select * from toggle_upvote(:'pid');
select pg_temp.as_(9112); select pg_temp.errcode($q$select * from toggle_upvote('$q$ || :'pid' || $q$')$q$) as muted_vote \gset
select 'muted voter' as note, :'muted_vote' as result;
reset role;
select pg_temp.verdict('SEC-16', (select status = 'idea' from projects where id = :'pid') and :'muted_vote' like '42501%',
  'new accounts do not auto-promote; muted accounts cannot vote');
-- SEC-17
select id as disc from disciplines where is_professional limit 1 \gset
select current_disclaimer_version('attestation') as v \gset
set role authenticated; select pg_temp.as_(9113);
insert into attestations(user_id,discipline_id,credential_type,title,disclaimer_version) values (pg_temp.uid(9113), :'disc', 'licence', 'Fake Bar License', :'v') returning id \gset a_
reset role;
update attestations set status='revoked' where id=:'a_id';
set role authenticated; select pg_temp.as_(9113);
delete from attestations where id=:'a_id';
reset role;
select pg_temp.verdict('SEC-17', exists (select 1 from attestations where id=:'a_id' and status='revoked'), 'revoked attestation survives an owner delete attempt');
