# CLAUDE.md – IRIMS Project Instructions

## Project

IRIMS (Integrated Resident Information Management System) is the CSC 106 team project for InnovaTech (ABJI1).

Design baselines:

- SRS v0.3
- LW7 UML Design Set
- LW8 HLD v1.0
- LW9 refined HLD v1.1
- LW10 style guide
- LW11 test plan

The design documents go in `docs/`.

## Architecture (do not change)

IRIMS is a **three-tier layered modular monolith**. Never split it into microservices or separately deployed services.

1. **Presentation – `client/`.** React UI.
   - Pages and controllers collect input and show results.
   - No business rules that the server does not also enforce.
   - No direct database access.
2. **Business Logic – `server/src/`.** One backend application.
   - `request-handler/` authenticates the session and checks the role for **every** protected request, then routes it. It holds no domain rules.
   - `modules/<name>/` holds each module's use cases, validation and domain rules.
   - **Household Management owns household membership.** Residents calls its interface; it never writes memberships directly.
3. **Data Access – `server/src/data-access/` and `database/`.**
   - Module-specific repositories are the only code that touches the database.
   - Schema changes go in `database/migrations/`. Synthetic data goes in `database/seeds/`.

## Requirement Sources

The team documents are in `C:\Users\Admin\Downloads\Innovatech CSC 106` (Project 1–11 `.docx`; the PDFs in `docs/` are LW6–LW11 and SRS v0.3).

- **Baseline:** SRS v0.3 and the LW4 Requirements Catalog.
- **Charter:** the LW1 Charter's wider scope (evacuation centers, relief resources, CSV/OCR import, staff/volunteers) was narrowed by LW4/SRS and is **not** in scope unless the team re-approves it.
- **Resident statuses:** follow LW7: active, deceased, transferred out. "Transferred in" and "Newborn" are registration types kept in the status history.
- **Membership history:** household membership history is kept as `HouseholdMembership` (LW7 association entity).

## Technology Stack (configured 2026-12-03)

- **Client** (`client/`):
  - React 19, TypeScript, Tailwind CSS 4 (`@tailwindcss/vite`), React Router 7, Vite
  - Vite proxies `/api` to the server on port 4000
  - Static files are served from the root `public/`
- **Server** (`server/`):
  - Express 5, TypeScript, run with `tsx watch`
  - Use Zod for request validation
- **Database:** Supabase PostgreSQL (not connected yet). Until then `server/src/data-access/local-store.ts` keeps data in `.local-data/irims-local.json`, seeded from `database/seeds/sample-data.json`. SQL migrations will go in `database/migrations/`.
- **Auth:** Supabase Auth.
  - The browser uses the **anon** key only, and only for sign-in.
  - The server uses the **service role** key. It must never reach the client.
  - Without Supabase keys the server runs a **development-only demo sign-in** (`modules/authentication`), with three password-less demo accounts. It is never enabled in production.
- **Workspaces:** an npm workspace (`client`, `server`). Run every command from the root.
- **Commands** (from the root):
  - `npm run dev` starts both apps
  - `npm test` runs Vitest (`tests/`)
  - `npm run typecheck`

## Request Flow (every protected endpoint)

`client → /api/<module> → authenticate → requirePermission('<perm>') → module → data-access repository → Supabase`

- `authenticate` and `requirePermission` live in `server/src/request-handler/index.ts`.
- The role comes from Supabase `app_metadata.role`. Users cannot change it; only the server, using the service role, can set it.
- Role permissions are defined **only** in `server/src/shared/permissions.ts`.
- `client/src/lib/modules.ts` mirrors those permissions so the UI can hide modules. That is cosmetic only, never a security check.
- Roles are PROVISIONAL (SRS §2.3, AD-002):
  - `admin`: Barangay Official / Administrator. **No health access by default.**
  - `personnel`: Authorized Barangay Personnel
  - `health`: Barangay Health Worker / Authorized Health Personnel

## Modules

| Module | Client | Server | Requirements | Status |
|---|---|---|---|---|
| Dashboard | `features/dashboard` | `modules/reporting` (`/api/dashboard`) | Overview | Built – local store |
| Residents | `features/residents` | `modules/residents` | FR-001, 002, 006, 007 | Built – local store |
| Households | `features/households` | `modules/households` | FR-003, 004, 005 | Built – local store |
| Disaster Listing | `features/disaster-listings` | `modules/disaster-listings` | FR-008 | Built – local store |
| Health Assessment (restricted) | `features/health-assessment` | `modules/health-assessment` | FR-011 | Built – provisional fields (OI-04) |
| Maternal Health (restricted) | `features/maternal-health` | `modules/maternal-health` | FR-009, 010 | Built – provisional fields (OI-05) |
| Reports | `features/reports` | `modules/reporting` | FR-014 | Built – local store |

"Built – local store" means implemented and tested (`tests/integration/api.test.ts` plus a manual browser run on 2026-12-03) against the TEMPORARY JSON store, not Supabase. See `docs/architecture/ARCHITECTURE.md` → "Temporary storage and Supabase migration".

Keep this table updated as modules are built. Only mark a module "Built" once it is implemented **and** tested.

**Residents are never deleted.** Death and transfers are status changes, and the status history is kept (FR-006, BR-002).

## Scope

- **In scope:** FR-001–FR-010, FR-014–FR-017 and NFR-001–NFR-008 from SRS v0.3.
- **Out of scope until approved:** FR-012 (immunization) and FR-013 (certification draft). Build them only as clearly marked optional modules, and only when asked.
- **Health fields:** don't invent health-assessment, pregnancy or prenatal fields beyond what the SRS or the team confirms.

## Security and Privacy Rules

- Check authorization server-side. Hiding a UI element is not access control.
- Health, pregnancy and prenatal data are restricted to authorized health roles (NFR-003, BR-005, BR-008). Never return them in general responses, reports or logs.
- Validate input on the server (FR-016). A failed save must never show a success message (NFR-007).
- Never commit secrets, `.env` files or real resident/health data. Use synthetic data only.
- Record user and timestamp for sensitive changes (NFR-008).

## Coding Standards (from LW10 STYLE_GUIDE)

- **Language:** TypeScript for app code, SQL for migrations (stack above).
- **Naming:**
  - camelCase for variables and functions
  - PascalCase for components, classes and types
  - UPPER_SNAKE_CASE for constants
  - snake_case for database tables and columns
- **Formatting:**
  - one shared formatter/linter config
  - 2-space indentation
  - blank lines separating validation, business logic and persistence
- **Comments:**
  - JSDoc on public functions and classes, citing SRS IDs (e.g. `FR-001`)
  - comments explain *why*, not *what*
- **Errors:** show safe, field-specific messages. Never expose raw database or credential errors.

## Git Workflow (from LW10 CONTRIBUTING)

- **Branches:**
  - `feature/<short-desc>`
  - `fix/<short-desc>`
  - `docs/<short-desc>`
  - `test/<short-desc>`
- **Commits:** imperative mood, with a scope, e.g. `feat(residents): add registration validation`.
- **Merging:** use a pull request with peer review. Never commit directly to `main`.

## Testing (from LW11)

- Test cases TC-001–TC-018 are listed in `docs/testing/`. Tests go in `tests/{client,server,integration}/`.
- Write expected results before running tests. Never fabricate results, defects or coverage numbers.
- Fix commits reference the defect ID (e.g. `fix(households): prevent duplicate membership (DF-002)`).

## Working Rules for Claude

- Don't deploy, create Supabase projects, or apply migrations to a remote database unless the user asks in that session.
- Sample data must be realistic Filipino names and addresses (Barangay Pangabugan puroks), and entirely synthetic. Never use real people or real medical data.
- Never claim a feature works until it has been run and tested.
- Don't build user management (OI-14) until it is approved. See `docs/requirements/OPEN_ITEMS.md`.
- Status corrections go only through `correctResidentStatus` (Administrator, reason required). Never edit or delete status-history entries.
- Don't overwrite existing files without asking.
- Keep the folder structure in `README.md`. Don't add folders or files that aren't needed.
