# Development Instructions

## Daily Workflow

1. `npm run dev` from the project root starts the server (port 4000) and the client (port 5173).
2. Work on a branch: `feature/<short-desc>`, `fix/<short-desc>`, `docs/…` or `test/…`. Never commit to `main` directly.
3. Before opening a PR, run `npm run typecheck` and `npm test`, then complete the LW10 peer-review checklist.

## Adding a Module Endpoint

1. **Repository** in `server/src/data-access/<area>/`. This is the only code that calls Supabase.
2. **Business logic** in `server/src/modules/<module>/`:
   - validate the input with Zod
   - apply the domain rules
   - call the repository
3. **Mount the router** in `server/src/app.ts` behind the request handler:
   ```ts
   app.use('/api/residents', authenticate, requirePermission('residents:read'), residentsRouter);
   ```
   For write routes, also call `requirePermission('residents:write')` inside the router.
4. **Screens** go in `client/src/features/<module>/` and call `api('/residents…')` from `client/src/lib/api.ts`.
5. **Tests** go in `tests/server`, `tests/client` or `tests/integration`. Link them to LW11 test case IDs where they match. `tests/integration/api.test.ts` runs the real API against a throw-away copy of the sample data.

## Error and Success Messages (FR-017, NFR-007)

- The server returns `{ error: "<plain message>" }` with the right status code:
  - 400 for validation errors, with field-specific messages
  - 401 when not signed in
  - 403 when the role lacks permission
  - 404 when not found
  - 500 for anything else
- Never send raw database or Supabase errors to the client. Log them on the server.
- The client shows a confirmation only after the server confirms the save.

## Demo Mode (No Supabase)

Without Supabase keys, the login page offers three demo accounts with no password:

| Account | Role | Sees |
|---|---|---|
| `admin@demo.irims.local` | Administrator | Everything except health and maternal records |
| `staff@demo.irims.local` | Barangay Staff | Residents, households, disasters, reports |
| `health@demo.irims.local` | Health Personnel | Health assessment and maternal health; residents and households read-only; resident, household, health and maternal reports |

- Records persist in `.local-data/irims-local.json`.
- `npm run reset-data` restores the sample data (backups in `.local-data/backups/` are kept).
- `npm run import-csv -- --replace` loads the 4,000-resident fictional dataset from `database/imports/` (stop the server first; see README).
- To change the sample data, edit `database/seeds/generate-sample-data.mjs` and run it. Use fictional data only.

## Correcting a Mistaken Status (OI-15, provisional)

- **Who:** Administrator only (`residents:correct-status`).
- **Where:** resident profile → **Correct status**.
- **What it does:** reverts the most recent status change, after a required reason and a confirmation step.
- **History:** the mistaken entry stays in the status history, and the correction is added as an entry marked "Correction" with the user and date.
- **Not undone automatically:**
  - Household membership ended by the mistaken change is not restored.
  - A correction cannot itself be corrected; use a normal status update instead.

## Assigning a Role to a Test User (Supabase)

Roles go in `app_metadata` and can only be set with the service role key, either from Supabase Studio (Authentication → user → raw app metadata) or from a server script:

```json
{ "role": "personnel" }
```

Valid roles are `admin`, `personnel` and `health`, as defined in `server/src/shared/permissions.ts`.

## Test Data

Use synthetic data only: realistic Filipino names and Barangay Pangabugan purok addresses, but no real people and no real health information. Seed files go in `database/seeds/`.
