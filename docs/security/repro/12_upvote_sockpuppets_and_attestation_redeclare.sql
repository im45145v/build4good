-- SEC-16: three brand-new accounts upvote -> auto promote idea -> needs-repo (REPO_UPVOTE_THRESHOLD=3); no trust/can_participate gate.
-- SEC-17: admin-revoked attestation can be deleted by its owner and re-declared as self_declared.
\ir _lib.sql
select pg_temp.mkuser(9110,0), pg_temp.mkuser(9111,0), pg_temp.mkuser(9112,0), pg_temp.mkuser(9113,1);
select id as pid, status from projects where status='idea' and hidden_at is null limit 1 \gset
insert into user_sanctions(user_id,kind,reason,created_by) values (pg_temp.uid(9112),'mute','x',pg_temp.uid(3));   -- even a MUTED account can vote
set role authenticated;
select pg_temp.as_(9110); select * from toggle_upvote(:'pid');
select pg_temp.as_(9111); select * from toggle_upvote(:'pid');
select pg_temp.as_(9112); select 'VULNERABLE if promoted = t (muted voter)' as expect, * from toggle_upvote(:'pid');
reset role;
-- SEC-17
select id as disc from disciplines where is_professional limit 1 \gset
select current_disclaimer_version('attestation') as v \gset
set role authenticated; select pg_temp.as_(9113);
insert into attestations(user_id,discipline_id,credential_type,title,disclaimer_version) values (pg_temp.uid(9113), :'disc', 'licence', 'Fake Bar License', :'v') returning id \gset a_
reset role;
update attestations set status='revoked' where id=:'a_id';     -- admin revoked (revoke_attestation)
set role authenticated; select pg_temp.as_(9113);
delete from attestations where id=:'a_id';
insert into attestations(user_id,discipline_id,credential_type,title,disclaimer_version) values (pg_temp.uid(9113), :'disc', 'licence', 'Fake Bar License', :'v') returning status;
reset role;
