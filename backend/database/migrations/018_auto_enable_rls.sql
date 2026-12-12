-- 017 only covered the tables that existed then. On Supabase, enable RLS on every table created later in
-- public. Event triggers need superuser, so this installs only on Supabase and never in the test schemas.
do $$
begin
  if current_schema() <> 'public' or not exists (select 1 from pg_roles where rolname = 'supabase_admin') then
    return;
  end if;

  execute $fn$
    create or replace function public.penjaga_rls_auto_enable() returns event_trigger
    language plpgsql set search_path = pg_catalog as $body$
    declare cmd record;
    begin
      for cmd in select * from pg_event_trigger_ddl_commands()
        where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
          and object_type in ('table', 'partitioned table') and schema_name = 'public'
      loop
        execute format('alter table if exists %s enable row level security', cmd.object_identity);
      end loop;
    end
    $body$
  $fn$;

  drop event trigger if exists penjaga_rls_auto_enable;
  create event trigger penjaga_rls_auto_enable on ddl_command_end
    when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
    execute function public.penjaga_rls_auto_enable();
end $$;
