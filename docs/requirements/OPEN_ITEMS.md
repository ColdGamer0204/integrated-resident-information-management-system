# Open Items – Requirements Needing Confirmation

Taken from SRS v0.3 (sections 2.3 and 7–8) and the LW8–LW11 risks. Don't build on these until they are confirmed; mark the related code `ponytail:` / TODO with the item ID.

| ID | Item | Affects | Needed From | Current Handling |
|---|---|---|---|---|
| OI-01 | Official resident fields from the Family Profiling Form (which fields are required) | FR-001 | Barangay | Build with the sample-form fields. Only name, sex and birthdate are required until confirmed |
| OI-02 | Household / family number format and duplicate rule | FR-003 | Barangay | Free text; no format rule (LW11 TC-003). Exact duplicates are rejected |
| OI-03 | Final role names and role-to-module permissions | FR-015 | Barangay / RHU | Provisional `admin` / `personnel` / `health` map |
| OI-04 | Health assessment fields | FR-011 | RHU / BHW | Module not built until fields are approved |
| OI-05 | Pregnancy and prenatal fields (LMP, EDD, visit fields) | FR-009, FR-010 | RHU | Minimal fields; no clinical calculations |
| OI-06 | Disaster listing fields, filters and export format | FR-008 | Barangay / BDRRMC | Purok and status filters, with a generation date |
| OI-07 | Record retention and archival periods | FR-006, BR-009 | Barangay | No deletion; status history kept |
| OI-08 | Report categories beyond resident and household counts | FR-014 | Barangay | Counts only |
| OI-09 | Immunization and certification modules | FR-012, FR-013 | Instructor / Barangay | Out of scope |
| OI-10 | Purok list for Barangay Pangabugan | FR-003, FR-008 | Barangay | **Resolved 2026-12-10 (from the project team):** Purok Yakal, Narra, Apitong, Tanguile, Lawaan-A, Lawaan-B. The list is `PUROKS` in `server/src/shared/types.ts` |
| OI-11 | Project Charter and Requirements Catalog (LW4) | — | Team | **Resolved:** found in `Downloads\Innovatech CSC 106` (Project 1 and 4) and reviewed 2026-12-03 |
| OI-12 | Resident status values (LW7 UC-04: active, deceased, transferred in/out) | FR-006 | Barangay | Statuses: active, deceased, transferred out. "Transferred in" and "Newborn" are registration types in the status history |
| OI-13 | Charter scope not carried into LW4/SRS: evacuation centers, evacuees, relief resources, CSV/OCR import, staff/volunteers, announcements | — | Team / Instructor | Not built. Confirm whether any return to scope |
| OI-14 | User account management module | FR-015 | Barangay + Team + Instructor | **Reviewed 2026-12-03 — not confirmed, not built.** See "OI-14 review" below |
| OI-15 | Correcting a mistaken resident status | FR-006, NFR-008 | Barangay | **Built (provisional rules):** Administrator only, reason required, confirmation step; reverts the most recent status change; the mistaken entry is kept and a correction entry records both statuses, date and user. Confirm who may correct and whether a supporting document is required |
| OI-16 | Large fictional dataset (4,000 residents / 800 households) – data-quality points | FR-001, FR-003, FR-004 | Instructor / team | **Imported as given, not corrected.** (a) The CSV has an age but no birthdate, so birthdates are estimated as 1 July of the birth year and labelled as estimates in each status history. (b) Households have no address, so editing one requires entering an address. (c) In all 800 households, the households file's "Household Head" name differs from the resident marked head in the residents file; IRIMS uses the residents file. (d) 1,095 residents have a sex that does not match Son/Daughter. (e) 21 household heads are deceased or transferred, so those households show no current head. (f) 18 pairs share first name, last name and age (different middle names); with estimated birthdates, the duplicate check (FR-016) blocks editing one of each pair until a real birthdate is entered. (g) The dataset used 8 numbered puroks; on 2026-12-10 they were renamed to the 6 real ones (1–6 in the OI-10 order, 7 → Yakal, 8 → Narra). (h) A household name field was added for search. Confirm whether the dataset should be corrected |
| OI-18 | Bulk import of residents and households from CSV in the app | FR-001, FR-003 | Barangay + Team + Instructor | **Built (provisional rules):** Administrator only (Import CSV page). Uses the same checks as `npm run import-csv`: every row is validated first and nothing is written if any row has a problem; IDs already stored are skipped; household numbers already used by another household are refused. Each imported resident's status history names the file and the Administrator. Confirm who may import and whether CSV import (OI-13) is in scope |

## OI-14 Review – User Management (2026-12-03)

**What the documents say**

- **SRS v0.3 §2.3:** the Barangay Official / Administrator should "authorize users".
- **SRS FR-015:** role-based access only. No FR creates, edits or deactivates accounts.
- **SRS §6.1:** "User Account / Role" (user ID, account status, role) is a data entity labelled *team proposal*.
- **SRS AD-002:** role design and permissions are not yet validated with the barangay.
- **LW7:** the Administrator's goals include "manage user access and role assignments", but there is no use case for it. UC-12 traces to login and access denial (SC-01, SC-15), not to account management.
- **LW6:** screens SC-01 to SC-15 contain no user-management screen.
- **LW1 Charter:** "User Login and Access Management – restricts functions according to assigned roles", not account administration.

**Decision:** not built. The need is implied for the Administrator but never specified as a requirement, use case or screen.

**Information and approval still needed before building it**

1. **Approval:** barangay and instructor confirmation that in-app user management is in scope, plus a new FR, use case and screen added to the SRS, LW6 and LW7.
2. **Account managers:** who may create, edit, deactivate or reactivate accounts (Administrator only?), and whether a second approval is needed.
3. **Final role list and permission matrix** (OI-03). In particular, whether any administrator ever gets health access.
4. **Account details to store:** display name, position, contact.
5. **Account lifecycle:** deactivation instead of deletion, handling of former personnel, and how long accounts and audit entries are kept (BR-009).
6. **Password policy:** initial passwords, resets and lockout.
7. **Interim approach:** until approved, accounts and roles can be managed in the Supabase dashboard (`app_metadata.role`) once Supabase is connected. Demo accounts are fixed.

## Technical Dependencies Still Missing

| Dependency | Status | Action |
|---|---|---|
| Supabase project (URL, anon key, service role key) | **Created:** project `IRIMS` (ref `jivvlmkhvvekkmkxdtep`, region ap-northeast-2, free plan). The app still runs on the temporary local store | The project owner copies the URL and keys into `server/.env` and `client/.env` (never committed), **after** the Supabase repositories are written. Adding the server key alone switches sign-in to Supabase while data stays local. See ARCHITECTURE.md |
| Supabase CLI | Not installed | Optional. `npx supabase` works without installing, and is only needed for a local database or applying migrations from the CLI |
| Database schema | **Applied 2026-12-03** via the Supabase SQL editor: `0001_initial_schema.sql` (10 tables, delete-blocking triggers) and `0002_security.sql` (RLS on, no policies, no anon/authenticated grants). `0003_service_role_grants.sql` (server role may read, add and change records) was added the same day after the live site failed with `42501`. Verified: RLS on all tables, the public key gets `42501 permission denied`, and resident deletes are refused | Supabase repositories built (branch `feature/supabase-repositories`, tested against a fake Supabase API). Next, each needing approval: load the data, create auth users with roles, turn off public sign-up |
| Git repository / GitHub remote | **Initialized 2026-12-03.** Remote: private repo `ColdGamer0204/integrated-resident-information-management-system` | Add the URL to the LW10 document. Future work follows LW10: `feature/…` branches and PRs into `main` |
