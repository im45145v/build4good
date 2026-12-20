\timing off
set session_replication_role = replica;   -- bulk load without triggers/counters (perf test only)
insert into users(id, email, name, handle, created_at)
select gen_random_uuid(), 'bulk'||g||'@x.invalid', 'Bulk User '||g, 'bulk'||g||'x', now() - interval '60 days' from generate_series(1,5000) g;
insert into threads(id, project_id, author_id, type, title, last_post_at, created_at, reply_count)
select gen_random_uuid(), (select id from projects order by id offset (g % 20) limit 1), (select id from users where handle like 'bulk%' order by id offset (g % 500) limit 1),
       (array['discussion','question','critique_request','resource'])[1 + g % 4], 'Bulk thread number '||g||' about forests and maps '||(g % 300),
       now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval, 10
from generate_series(1,6000) g;
insert into posts(id, thread_id, project_id, author_id, body, created_at)
select gen_random_uuid(), t.id, t.project_id, (select id from users where handle like 'bulk%' order by id offset (r % 700) limit 1),
       'Post '||r||' discussing satellite imagery cloud mask word'||((r*7 + length(t.title)*13 + extract(epoch from t.created_at)::int) % 400)||' and community mapping ideas', t.created_at + (r || ' seconds')::interval
from threads t, generate_series(1,8) r where t.title like 'Bulk thread%';
set session_replication_role = origin;
analyze;
select count(*) threads, (select count(*) from posts) posts, (select count(*) from users) users from threads;
