-- Supabase exposes the public schema through its REST API. The app only connects as the table owner
-- (which bypasses RLS), so enabling RLS with no policies denies the anon and authenticated API roles.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = current_schema() loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- The trigger body references no objects, so an empty search_path is safe.
alter function penjaga_audit_append_only() set search_path = '';
