# IRIMS – Integrated Resident Information Management System

CSC 106 – Software Engineering 1 · Team InnovaTech (ABJI1)
Members: Rashyll Y. Barruga • Mark Warren Castillon • Ashnaira Cena
Instructor: Mr. Elbert Moyon

## Overview

IRIMS is a barangay system for resident and household records, resident status history, newborn registration, disaster/calamity listings, authorized reports, and restricted pregnancy, prenatal, and health-assessment records.

The requirements baseline is **SRS v0.3 (For Review)**. Immunization (FR-012) and certification drafts (FR-013) are optional and stay out of scope until approved.

## Architecture

IRIMS uses a **three-tier layered modular monolith**. It is one deployable application, not microservices.

| Tier | Folder | Contents |
|---|---|---|
| Presentation | `client/` | React UI: pages, components, feature screens |
| Business Logic | `server/src/request-handler`, `server/src/modules` | One backend app. The request handler checks session and role, then routes to modules that own their rules |
| Data Access | `server/src/data-access`, `database/` | Module-specific repositories, plus one shared relational database (migrations, seeds) |

Rules:

- The UI never accesses the database directly.
- Every protected request passes the authorization check in the request handler.
- Only repositories talk to the database.

## Folder Structure

```text
IRIMS/
├── client/src/
│   ├── components/  pages/  styles/  lib/
│   ├── features/auth/
│   └── features/{residents, households, disaster-listings, reports,
│                 health-assessment, maternal-health}/
├── client/public/                 # favicon.ico, favicon-32.png, apple-touch-icon.png
│   └── assets/irims-logo.png       # official logo master (+ 512/192 px copies)
├── server/src/
│   ├── request-handler/
│   ├── modules/{authentication, residents, households, disaster-listings,
│   │            reporting, health-assessment, maternal-health}/
│   ├── data-access/{resident-household, health-records, user-role-audit, reporting}/
│   └── shared/
├── database/{migrations, seeds, imports}/                # seeds: sample data (JSON); imports: 4,000-resident CSV set
├── docs/{requirements, architecture, design, testing}/   # SRS v0.3 + LW6–LW11 PDFs
├── tests/{client, server, integration}/
├── .gitignore
├── README.md
└── CLAUDE.md
```

## Technology Stack

| Layer | Technology |
|---|---|
| Presentation | React 19, TypeScript, Tailwind CSS 4, React Router 7, Vite |
| Business Logic | Node.js, Express 5 (TypeScript), Zod validation |
| Data Access | Supabase (PostgreSQL), accessed only through server repositories |
| Authentication | Supabase Auth (email + password). The role is stored in `app_metadata` and checked on the server |
| Testing | Vitest |

## Setup

Requirements: Node.js 20 or newer (tested on v24) and npm.

1. Install dependencies from the project root:
   ```bash
   npm install
   ```
2. Create the environment files:
   - Copy `client/.env.example` to `client/.env` and add the Supabase URL and **anon** key.
   - Copy `server/.env.example` to `server/.env` and add the Supabase URL and **service role** key.
   - Find both keys in the Supabase dashboard under Project Settings → API.
   - Never commit `.env` files.
3. Start the app:
   ```bash
   npm run dev
   ```
   - Client: http://localhost:5173
   - Server: http://localhost:4000 (check it at http://localhost:4000/api/health)

### Quick Start for Manual Testing (Windows)

Double-click **`start-irims.bat`** in the project folder.

- **First run:** it installs dependencies.
- **Every run:** it starts the server and the client, then opens http://localhost:5173.
- **To stop:** close the window.

### Running without Supabase (current state)

The `.env` files are optional for now. Without Supabase keys the app runs in **development demo mode**:

- **Sign-in:** the login page offers three demo accounts with no password: **Administrator**, **Barangay Staff** and **Health Personnel**.
- **Data:** records are saved in a local JSON file, `.local-data/irims-local.json`. On first start it is created from the fictional sample data in `database/seeds/sample-data.json`, and it is kept across browser refreshes and server restarts.
- **Reset:** `npm run reset-data` clears the local data (backups are kept). The sample data reloads on the next start.

### Importing residents from CSV in the app (Administrator)

Signed in as Administrator, open **Import CSV** in the menu, choose the residents and households CSV files (same columns as the files in `database/imports/`), click **Check files**, then **Import**. Nothing is written if any row has a problem, and records already stored are skipped, so the same files can be imported again safely. Each file can be up to 2 MB.

### Importing the large fictional dataset (4,000 residents / 800 households)

The CSV files are in `database/imports/` (fictional data only). Stop IRIMS first, because the running server keeps the data in memory and would overwrite the import. Then:

```bash
npm run import-csv -- --replace   # first import: replaces the records with the CSV dataset
npm run import-csv                # later runs: adds only IDs not already present (no duplicates)
```

- Every row is checked with the same validation rules as the forms. On any error nothing is written, and the problems are listed.
- Resident IDs (`RES-00001`) and Household IDs (`HH-0001`) are kept as the record IDs, and household membership and relationships are kept.
- Before writing, the current data file is copied to `.local-data/backups/`. To restore a backup, stop IRIMS and copy the backup over `.local-data/irims-local.json`.
- `--replace` also removes the sample disaster, health and pregnancy records, because they refer to sample residents that no longer exist. They remain in the backup, and `npm run reset-data` brings the sample data back.
- The output lists data-quality warnings (see OPEN_ITEMS OI-16) and a final verification of counts, IDs and household links.
- **Not secure:** demo mode is for development only. Anyone who can reach the dev server can sign in as any role, and the data file is not encrypted. Never enter real resident or health information. Demo sign-in is switched off when `NODE_ENV=production` or when Supabase keys are set.

## Android App (Capacitor)

`client/android/` is a Capacitor 7 Android project. The app opens the live IRIMS site (https://irims-omega.vercel.app, set in `client/capacitor.config.json`), so it always runs the current version and uses the same sign-in and role checks as the website.

Build the APK (needs JDK 21 and the Android SDK with platform 35; set `JAVA_HOME`, and `sdk.dir` in `client/android/local.properties`):

```bash
npm run build -w client
cd client
rm dist/IRIMS.apk             # keep the old APK out of the new one
npx cap sync android
cd android
./gradlew assembleDebug        # output: app/build/outputs/apk/debug/app-debug.apk
```

Install it on an Android phone by copying the APK over and allowing "Install unknown apps" for the file manager, or with `adb install app-debug.apk`.

The **Download app** button (sign-in page and top bar) serves `client/public/IRIMS.apk`. After rebuilding, copy the new APK over that file. Normal website changes don't need a rebuild. On iPhone and iPad, where app files from websites are blocked, the button shows the Add to Home Screen steps instead; `client/public/manifest.webmanifest` makes the added icon open full screen.

## Scripts (run from the project root)

| Command | Purpose |
|---|---|
| `npm run dev` | Start the server and client together with hot reload |
| `npm test` | Run the tests in `tests/` |
| `npm run typecheck` | Type-check the server and client |
| `npm run build` | Production build |
| `npm run reset-data` | Delete the local demo data (reloads sample data on next start; backups are kept) |
| `npm run import-csv` | Import the fictional CSV dataset from `database/imports/` (see above) |

More documentation:
- [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- [docs/requirements/OPEN_ITEMS.md](docs/requirements/OPEN_ITEMS.md)

## Data Rule

Use **synthetic test data only**. Never commit real resident, household, or health information, or any credentials.
