# IRIMS Architecture Overview

**Style:** three-tier layered modular monolith (LW8 ADR-01, refined in LW9 HLD v1.1). The app is one deployable server plus one browser client. There are no microservices.

The design documents are in this folder: `LW8_HLD_v1.0.pdf` and `LW9_Design_Audit_HLD_v1.1.pdf`.

```text
┌──────────────────────── Tier 1 – Presentation (client/) ────────────────────────┐
│ React pages + feature screens · AuthProvider (Supabase sign-in, session token)   │
│ UI hides modules the role cannot use (cosmetic only)                             │
└──────────────────────────────┬───────────────────────────────────────────────────┘
                               │ HTTPS/JSON  /api/*  + Authorization: Bearer <token>
┌──────────────────────────────▼──── Tier 2 – Business Logic (server/) ─────────────┐
│ request-handler: authenticate → requirePermission  (LW9 F1: single enforcement)   │
│ modules/: authentication · residents · households · disaster-listings ·           │
│           reporting · health-assessment* · maternal-health*   (* restricted)      │
│ shared/: config, role→permission map                                              │
└──────────────────────────────┬───────────────────────────────────────────────────┘
                               │ repository calls
┌──────────────────────────────▼──── Tier 3 – Data Access ──────────────────────────┐
│ data-access/: resident-household · health-records · user-role-audit · reporting   │
│ Supabase PostgreSQL (database/migrations, database/seeds)                         │
└──────────────────────────────────────────────────────────────────────────────────┘
```

## Key Decisions

| Decision | Reason | Source |
|---|---|---|
| The browser never queries the database. It only calls `/api` | Keeps validation and permission checks on the server (NFR-002, FR-016) | LW8 D2, D4 |
| One request handler checks every protected request | One visible place where access is enforced | LW9 F1 |
| The role is stored in Supabase `app_metadata.role` and read by the server | Users cannot raise their own role | FR-015 |
| Health access is not granted to `admin` by default | SRS §2.3: sensitive health access only if formally authorized | NFR-003, BR-005 |
| Household Management owns membership changes | Avoids two modules writing the same links | LW9 F4 |
| Repositories are split per module, not one generic block | Data ownership stays visible, and health data stays isolated | LW9 F5 |
| Residents are never hard-deleted; status changes are kept as history | Historical records must be preserved | FR-006, BR-002 |
| Immunization and certification are not built | Could Have scope, pending approval | FR-012, FR-013 |
| Household membership history is a separate record (start/end date) | A resident's earlier households are kept | LW7 HouseholdMembership |
| Disaster listings are built from current membership each time they are opened | The listing always reflects current records | FR-008, BR-007 |

## Temporary Storage and Supabase Migration

Supabase is not connected yet, so the Data Access tier uses a **temporary local JSON store**.

- **Where data lives:** on the server in `.local-data/irims-local.json` (git-ignored).
  - It is created from `database/seeds/sample-data.json` (fictional) on first start.
  - It survives browser refreshes and server restarts.
  - `npm run reset-data` clears it.
- **Why on the server and not the browser's localStorage:** keeping the data behind the API means the server's permission checks are real. Health records are never sent to a role that may not see them.
- **Limits:** this is not production storage.
  - No encryption at rest.
  - No backups.
  - Single process only.
  - Demo sign-in has no passwords.

### Files that change when Supabase is connected

| File | Change |
|---|---|
| `database/migrations/0001_initial_schema.sql` (new) | Tables matching `server/src/shared/types.ts`: residents, resident_status_history, households, household_memberships, disasters (+ affected households), health_assessments, pregnancies, prenatal_visits, activity_log. Add row-level security on the health tables. |
| `server/src/data-access/resident-household/index.ts` | Replace `localCollection(...)` with Supabase queries that keep the same methods (`list`, `get`, `insert`, `update`). |
| `server/src/data-access/health-records/index.ts` | Same as above, for the health tables. |
| `server/src/data-access/reporting/index.ts` | Same as above, for disasters. |
| `server/src/data-access/user-role-audit/index.ts` | Activity log goes to a table; `demoSessionRepository` is no longer used. |
| `server/src/data-access/local-store.ts` | Delete once no repository imports it. |
| `server/src/modules/*/service.ts` | Optional for performance: move search/filter from in-memory `.filter()` into repository queries. Business rules stay as they are. |
| `server/.env`, `client/.env` | Add Supabase URL and keys. Demo sign-in turns off automatically and Supabase Auth is used (`request-handler/index.ts` already supports both). |

Nothing in `client/` needs to change: the client only talks to `/api`.
