-- Re-verification of the auditor's "checked and found fine" claims after 0015.
\ir _lib.sql
select pg_temp.verdict('CLEAN-1-rls',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
              where n.nspname='public' and c.relkind='r' and not c.relrowsecurity),
  'every public table has RLS enabled: ' || coalesce((select string_agg(c.relname, ',') from pg_class c join pg_namespace n on n.oid=c.relnamespace
              where n.nspname='public' and c.relkind='r' and not c.relrowsecurity), 'none missing'));
select pg_temp.verdict('CLEAN-2-search-path',
  not exists (select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.prosecdef
              and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%')),
  (select count(*) from pg_proc p where p.pronamespace='public'::regnamespace and p.prosecdef)::text || ' definer functions, all with search_path pinned');
select pg_temp.verdict('CLEAN-3-cron-not-executable',
  not exists (select 1 from unnest(array['refresh_hot_threads()','recompute_all_trust_levels()','recompute_trust_level(uuid)','expire_needs()','prune_notifications()',
        'project_webhook_internal(uuid)','_set_hidden(text,uuid,boolean,text,uuid)','_active_team_size(uuid)','_create_invitation(uuid,uuid,text,text,smallint)']) f
        where has_function_privilege('anon', 'public.'||f, 'EXECUTE') or has_function_privilege('authenticated', 'public.'||f, 'EXECUTE')),
  'cron / internal functions are not executable by anon or authenticated');
select pg_temp.verdict('CLEAN-4-notify-ledger',
  not has_function_privilege('authenticated','public.notify(uuid,text,uuid,uuid,uuid,uuid,uuid,jsonb,text)','EXECUTE')
  and not has_function_privilege('authenticated','public.ledger_credit(uuid,uuid,text,uuid,smallint,smallint,text)','EXECUTE'),
  'notify() and ledger_credit() stay internal');
select pg_temp.verdict('CLEAN-5-views-invoker',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
              where n.nspname='public' and c.relkind='v' and not coalesce((select option_value from pg_options_to_table(c.reloptions) where option_name='security_invoker'),'false')::boolean),
  'all public views are security_invoker');
select pg_temp.verdict('CLEAN-6-email-column',
  not has_column_privilege('anon','public.users','email','SELECT') and not has_column_privilege('authenticated','public.users','email','SELECT'),
  'users.email not selectable by clients');
