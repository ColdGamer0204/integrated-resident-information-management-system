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

Until Supabase keys are added to `server/.env`, the Data Access tier uses a **temporary local JSON store**.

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

### Supabase data access (built)

The server picks the store when it starts. If `server/.env` contains `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, it uses **Supabase for data and for sign-in**. Otherwise it uses the local JSON store and demo sign-in. `GET /api/health` reports `dataStore` and `authMode`.

| File | Role |
|---|---|
| `database/migrations/0001_initial_schema.sql` | Tables matching `server/src/shared/types.ts`, with text IDs, one-active-head / one-open-membership / one-ongoing-pregnancy rules, and delete-blocking triggers (BR-002). **Applied 2026-12-03.** |
| `database/migrations/0002_security.sql` | RLS on every table with no policies, and no access for `anon` / `authenticated`. Only the server's service role reads or writes. **Applied 2026-12-03.** |
| `database/migrations/0003_service_role_grants.sql` | Grants the server's service role `select/insert/update` on every table (and `delete` on the disaster link table only). New Supabase projects do not grant these by default; without it every read failed with `42501`. **Applied 2026-12-03.** |
| `server/src/data-access/supabase-store.ts` | `supabaseCollection()` uses the same `list/get/insert/update` methods as the local store. It handles camelCase ↔ snake_case, reads more than 1,000 rows in pages, and maps constraint errors to 409/400. Disasters keep `affectedHouseholdIds` in `disaster_affected_households`. |
| `server/src/data-access/*/index.ts` | Each repository calls `collection(key, table)`, which uses Supabase when configured and the local store otherwise. Demo sessions always stay local (demo mode only). |
| `tests/server/supabase-store.test.ts`, `tests/integration/supabase-mode.test.ts` | Check the field-to-column mapping against the migration file. Run the API in Supabase mode against an in-memory fake of the Supabase API. |

**Status of the switch to Supabase**
1. Done 2026-12-03: the fictional 32-resident sample (`database/seeds/sample-data.json`) was loaded into Supabase and checked by row counts. The 4,000-resident CSV set is still local only.
2. Done 2026-12-03: public sign-up is off. Still to do: invite the three staff accounts and set `app_metadata.role` (`admin` / `personnel` / `health`). Invited staff choose their own password on the "Choose your password" screen.
3. Still to do: the owner puts the URL and keys in the Vercel environment variables (and `server/.env` / `client/.env` locally, never committed), then runs a read-only smoke test.
4. Performance: services still load whole tables and filter in memory. With 4,000 residents this means a few paged requests per list call. Moving search, filters and paging into repository queries is the next optimisation. Business rules do not change.
5. Multi-table writes (for example registering a resident and adding its status history) are not one database transaction. Move them into Postgres functions if partial writes become a concern.

**Hosting (Vercel)**: `vercel.json` builds both workspaces, serves `client/dist`, and sends every `/api/*` request to `api/index.mjs`, which runs the same Express app as a serverless function. The browser and API share one origin. Environment variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (secret, entered by the owner only), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. On Vercel `NODE_ENV=production`, so demo sign-in is always off.

Nothing in `client/` needs to change: the client only talks to `/api`.
