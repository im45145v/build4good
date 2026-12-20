\pset pager off
\echo === Q1 keyset thread list per project (superuser, shows index use)
explain (analyze, costs off, timing on) select id, title, last_post_at from threads where project_id=(select project_id from threads where title like 'Bulk thread number 7 %' limit 1) and hidden_at is null and deleted_at is null and (last_post_at, id) < (now() - interval '2 days', 'ffffffff-ffff-ffff-ffff-ffffffffffff') order by last_post_at desc, id desc limit 20;
\echo === Q2 posts of a thread
explain (analyze, costs off, timing on) select id, body from posts where thread_id=(select id from threads where title like 'Bulk thread number 7 %' limit 1) order by created_at, id limit 50;
\echo === Q3 FTS on posts
explain (analyze, costs off, timing on) select id from posts where search @@ websearch_to_tsquery('english','word123') limit 20;
\echo === Q4 people typeahead trigram
explain (analyze, costs off, timing on) select handle from users where handle ilike '%ulk123%' limit 10;
\echo === Q5 as authenticated (RLS active): thread list
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',false);
explain (analyze, costs off, timing on) select id, title from threads where project_id=(select project_id from threads where title like 'Bulk thread number 7 %' limit 1) and hidden_at is null and deleted_at is null and (last_post_at, id) < (now() - interval '2 days', 'ffffffff-ffff-ffff-ffff-ffffffffffff') order by last_post_at desc, id desc limit 20;
\echo === Q6 as authenticated: posts page under RLS (50 rows)
explain (analyze, costs off, timing on) select id from posts where thread_id=(select id from threads where title like 'Bulk thread number 7 %' limit 1) order by created_at, id limit 50;
\echo === Q7 search_all as authenticated
explain (analyze, costs off, timing on) select * from search_all('satellite imagery cloud mask', null, 20, 0);
\echo === Q8 my_feed
explain (analyze, costs off, timing on) select * from my_feed(30);
reset role;
\echo === Q9 refresh hot MV
\timing on
select refresh_hot_threads();
\timing off
