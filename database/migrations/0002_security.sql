-- IRIMS 0002 – database permissions (row-level security)
--
-- Architecture (LW8/LW9, ARCHITECTURE.md): the browser never reads or writes tables directly.
-- Every request goes to the IRIMS server, which checks the user's session and role
-- (app_metadata.role: admin / personnel / health) and then uses the service role key.
--
-- So the database denies everything to the public API roles:
--   * RLS is enabled on every table with NO policies → anon/authenticated see no rows.
--   * Table privileges are revoked from anon/authenticated → requests fail outright.
-- The service role (server only, never in the client) bypasses RLS by design.
-- A leaked anon key or a signed-in user calling the REST API directly can therefore read nothing,
-- including health and maternal records (NFR-002, NFR-003, BR-008).

begin;

do $$
declare
  t text;
begin
  foreach t in array array[
    'households', 'residents', 'resident_status_history', 'household_memberships',
    'disasters', 'disaster_affected_households',
    'health_assessments', 'pregnancies', 'prenatal_visits', 'activity_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end
$$;

revoke execute on function public.irims_prevent_delete() from public, anon, authenticated;

comment on table public.health_assessments is 'Sensitive (FR-011). Server access only; IRIMS grants it to the health role.';
comment on table public.pregnancies is 'Sensitive (FR-009). Server access only; IRIMS grants it to the health role.';
comment on table public.prenatal_visits is 'Sensitive (FR-010). Server access only; IRIMS grants it to the health role.';

commit;
