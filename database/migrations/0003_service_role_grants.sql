-- IRIMS 0003 – let the IRIMS server (service role) use the tables
--
-- New Supabase projects no longer grant table privileges to service_role automatically, so after
-- 0001/0002 the server's role had only REFERENCES/TRIGGER/TRUNCATE and every read failed with 42501.
-- Least privilege: read, add and change records. DELETE only on the disaster link table, where
-- editing a disaster's affected households removes links; all other tables keep their
-- prevent-delete triggers (BR-002). anon/authenticated stay locked out (0002).

begin;

grant select, insert, update on table
  public.households, public.residents, public.resident_status_history, public.household_memberships,
  public.disasters, public.disaster_affected_households,
  public.health_assessments, public.pregnancies, public.prenatal_visits, public.activity_log
to service_role;

grant delete on table public.disaster_affected_households to service_role;

commit;
