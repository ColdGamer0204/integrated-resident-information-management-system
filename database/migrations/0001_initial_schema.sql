-- IRIMS 0001 – initial schema (Supabase / PostgreSQL)
-- Mirrors server/src/shared/types.ts (LocalDatabase). Text IDs keep the existing record IDs
-- (e.g. RES-00001, HH-0001, res-1a2b3c4d) so local data can be moved over unchanged.
--
-- Provisional value lists (puroks, relationships, civil status – OPEN_ITEMS OI-01, OI-10) are
-- validated by the server, not by CHECK constraints, so they can change without a migration.
-- Fixed lifecycle values (sex, resident status, pregnancy status) are enforced here.

begin;

-- ---------------------------------------------------------------- households (FR-003)
create table public.households (
  id                  text primary key,
  household_number    text not null check (length(trim(household_number)) between 1 and 30),
  household_name      text not null default '',
  purok               text not null,
  address             text not null default '',
  residency_type      text not null default '',
  years_of_residency  integer check (years_of_residency between 0 and 120),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
-- OI-02: household numbers are unique (case-insensitive) until the numbering format is confirmed.
create unique index households_number_key on public.households (lower(household_number));

-- ---------------------------------------------------------------- residents (FR-001, FR-002, FR-006)
create table public.residents (
  id                      text primary key,
  first_name              text not null check (length(trim(first_name)) between 1 and 60),
  middle_name             text not null default '',
  last_name               text not null check (length(trim(last_name)) between 1 and 60),
  suffix                  text not null default '',
  sex                     text not null check (sex in ('male', 'female')),
  birth_date              date not null,
  civil_status            text not null default '',
  purok                   text not null default '',
  address                 text not null default '',
  contact_number          text not null default '',
  occupation              text not null default '',
  educational_attainment  text not null default '',
  religion                text not null default '',
  is_pwd                  boolean not null default false,
  is_4ps_member           boolean not null default false,
  status                  text not null default 'active' check (status in ('active', 'deceased', 'transferred-out')),
  -- Current household link; owned by Household Management (LW9 F4). History is in household_memberships.
  household_id            text references public.households (id) on delete restrict,
  relationship_to_head    text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check ((household_id is null) = (relationship_to_head is null))
);
create index residents_household_idx on public.residents (household_id);
create index residents_name_idx on public.residents (lower(last_name), lower(first_name));
create index residents_status_idx on public.residents (status);
-- BR-001: at most one active household head per household.
create unique index residents_one_active_head on public.residents (household_id)
  where relationship_to_head = 'Head' and status = 'active';

-- ---------------------------------------------------------------- status history (FR-006, BR-002, OI-15)
create table public.resident_status_history (
  id              text primary key,
  resident_id     text not null references public.residents (id) on delete restrict,
  from_status     text check (from_status in ('active', 'deceased', 'transferred-out')),
  to_status       text not null check (to_status in ('active', 'deceased', 'transferred-out')),
  effective_date  date not null,
  reason          text not null default '',
  recorded_by     text not null,
  recorded_at     timestamptz not null default now(),
  is_correction   boolean not null default false
);
create index status_history_resident_idx on public.resident_status_history (resident_id, recorded_at desc);

-- ---------------------------------------------------------------- household membership history (LW7)
create table public.household_memberships (
  id               text primary key,
  resident_id      text not null references public.residents (id) on delete restrict,
  household_id     text not null references public.households (id) on delete restrict,
  family_position  text not null,
  start_date       date not null,
  end_date         date,
  end_reason       text not null default '',
  check (end_date is null or end_date >= start_date)
);
create index memberships_household_idx on public.household_memberships (household_id);
-- A resident has at most one open membership at a time.
create unique index memberships_one_open on public.household_memberships (resident_id) where end_date is null;

-- ---------------------------------------------------------------- disasters (FR-008, BR-007)
create table public.disasters (
  id             text primary key,
  name           text not null check (length(trim(name)) between 1 and 120),
  type           text not null,
  date_occurred  date not null,
  description    text not null default '',
  recorded_by    text not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create table public.disaster_affected_households (
  disaster_id   text not null references public.disasters (id) on delete cascade,
  household_id  text not null references public.households (id) on delete restrict,
  primary key (disaster_id, household_id)
);
create index disaster_affected_household_idx on public.disaster_affected_households (household_id);

-- ---------------------------------------------------------------- health records (FR-011; sensitive, NFR-003)
-- Fields are provisional pending RHU confirmation (OI-04, OI-05): all measurements optional.
create table public.health_assessments (
  id               text primary key,
  resident_id      text not null references public.residents (id) on delete restrict,
  assessment_date  date not null,
  height_cm        numeric(5, 1),
  weight_kg        numeric(5, 1),
  blood_pressure   text not null default '',
  findings         text not null default '',
  remarks          text not null default '',
  assessed_by      text not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index health_assessments_resident_idx on public.health_assessments (resident_id);

-- ---------------------------------------------------------------- maternal health (FR-009, FR-010; sensitive)
create table public.pregnancies (
  id            text primary key,
  resident_id   text not null references public.residents (id) on delete restrict,
  lmp           date,
  edd           date,
  gravida       integer check (gravida >= 0),
  para          integer check (para >= 0),
  status        text not null default 'ongoing' check (status in ('ongoing', 'delivered', 'closed')),
  outcome_date  date,
  remarks       text not null default '',
  recorded_by   text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index pregnancies_resident_idx on public.pregnancies (resident_id);
-- At most one ongoing pregnancy record per resident.
create unique index pregnancies_one_ongoing on public.pregnancies (resident_id) where status = 'ongoing';

create table public.prenatal_visits (
  id               text primary key,
  pregnancy_id     text not null references public.pregnancies (id) on delete restrict,
  visit_date       date not null,
  gestation_weeks  integer check (gestation_weeks between 0 and 45),
  weight_kg        numeric(5, 1),
  blood_pressure   text not null default '',
  remarks          text not null default '',
  next_visit_date  date,
  recorded_by      text not null,
  created_at       timestamptz not null default now()
);
create index prenatal_visits_pregnancy_idx on public.prenatal_visits (pregnancy_id, visit_date);

-- ---------------------------------------------------------------- audit trail (NFR-008)
create table public.activity_log (
  id           text primary key,
  at           timestamptz not null default now(),
  user_email   text not null,
  action       text not null,
  entity_type  text not null check (entity_type in ('resident', 'household', 'disaster', 'health-assessment', 'pregnancy')),
  entity_id    text not null,
  summary      text not null default '',
  sensitive    boolean not null default false -- shown only to health roles
);
create index activity_log_at_idx on public.activity_log (at desc);

-- ---------------------------------------------------------------- records are never deleted (BR-002, NFR-008)
create function public.irims_prevent_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'IRIMS: % records are never deleted (BR-002). Change the status instead.', tg_table_name;
end;
$$;

create trigger residents_no_delete before delete on public.residents
  for each row execute function public.irims_prevent_delete();
create trigger status_history_no_delete before delete on public.resident_status_history
  for each row execute function public.irims_prevent_delete();
create trigger memberships_no_delete before delete on public.household_memberships
  for each row execute function public.irims_prevent_delete();
create trigger health_assessments_no_delete before delete on public.health_assessments
  for each row execute function public.irims_prevent_delete();
create trigger pregnancies_no_delete before delete on public.pregnancies
  for each row execute function public.irims_prevent_delete();
create trigger prenatal_visits_no_delete before delete on public.prenatal_visits
  for each row execute function public.irims_prevent_delete();
create trigger activity_log_no_delete before delete on public.activity_log
  for each row execute function public.irims_prevent_delete();

commit;
