# Phased Implementation Plan (Phases 1–9)

Each phase ends with a concrete review: implemented files, test execution results, failures fixed, and explicit flags for anything requiring real Android/AR hardware.

---

## Phase 1 — Architecture, Schemas, Contracts & Repo Foundation *(Current)*
- **Deliverables:**
  - Monorepo structure initialized with Git (`.gitignore`, `.env.example`, READMEs).
  - System architecture & local toolchain feasibility audit.
  - PostgreSQL schema + migrations (`0001_initial_schema.sql`, `0002_seed_reference_data.sql`).
  - Mobile SQLite offline schema (`sqlite_schema.sql`) verified with Python `sqlite3`.
  - OpenAPI 3.1 contract (`backend/api/openapi.yaml`) + API & sync spec.
  - QR certification & cryptographic signing specification.
  - Security, privacy, and RBAC design.
  - Safety content & Hindi/Santali (Ol Chiki) localization review protocol.
  - Acceptance test plan aligned to Section 14.
- **Exit Gate:** SQLite schema passes constraint & negative tests; OpenAPI YAML parses cleanly; schema parity verified across Postgres, SQLite, and docs.

---

## Phase 2 — Design System & Admin Dashboard Shell
- **Deliverables:**
  - Scaffold Vite + React + TypeScript + Tailwind CSS in `admin-dashboard/`.
  - Implement industrial design tokens (`#171C22`, `#252D35`, `#F5F4EF`, `#FFFFFF`, `#F28C28`, semantic colors) and font stack (`Inter`, `Noto Sans Devanagari`, `Noto Sans Ol Chiki`).
  - Reusable component system: buttons, sidebar/top nav, breadcrumbs, status badges (icon + text + color), progress bars, data tables, search/filter bars, modals, toast notifications, empty/loading/error states, offline indicator, language selector.
  - Responsive layout & routing for Login, Overview, Workers, Training Modules, Certificates, QR Verifier, Analytics, Audit Logs.
  - Explicit empty states when backend DB has zero rows (no hardcoded fake charts).
- **Exit Gate:** `npm run build` and TypeScript type-check pass with zero errors; zero console warnings; responsive layout verified at desktop and tablet breakpoints.

---

## Phase 3 — Mobile App Core, Localization & Offline Database
- **Deliverables:**
  - Unity project config (`Packages/manifest.json`, settings notes) inside `mobile-app/UnityProject/`.
  - C# SQLite repository layer matching `backend/database/sqlite_schema.sql`.
  - Onboarding flow (Welcome → Language → Camera explanation → Worker ID/local profile → Home).
  - Home dashboard, Module catalogue, Settings & accessibility controls (large text, audio toggle).
  - Localization manager with complete `en`, `hi`, and `sat` (flagged `PENDING_REVIEW` until certified translators approve) key catalogs + missing-key automated checker.
- **Exit Gate:** Localization key-parity check passes; C# repository compiles cleanly (full Android build requires Unity + Android SDK).

---

## Phase 4 — AR Module 01: Fire Safety & Emergency Evacuation
- **Deliverables:**
  - `IScenarioPresenter` abstraction supporting both ARCore plane placement and interactive 3D fallback.
  - Fire hazard placement, extinguisher class recognition (A/B/C/D/Electrical safe limits), PPE selection, alarm activation, evacuation route & assembly point interaction.
  - Audio cue hooks & visual step guidance (never instructs approaching dangerous active fires).
- **Exit Gate:** State-machine logic & competency event logging verified in tests; AR tracking/lighting explicitly marked `REQUIRES REAL DEVICE`.

---

## Phase 5 — AR Module 02: Gas Leak & Confined Space Safety
- **Deliverables:**
  - Confined-space entry props, simulated gas plume/hazard markers, interactive gas detector reading interpreter (O2, LEL, H2S, CO thresholds).
  - Permit-to-work & isolation checklist, ventilation/atmospheric testing steps, emergency reporting & no-untrained-rescue reinforcement.
  - Full 3D fallback parity.
- **Exit Gate:** Safety review rules satisfied; threshold simulation tests pass; AR placement explicitly marked `REQUIRES REAL DEVICE`.

---

## Phase 6 — Practical Assessment Engine
- **Deliverables:**
  - Shared data-driven assessment schema & deterministic shuffle-seed engine (works offline in C# and server-side in TypeScript for score verification).
  - Supports Hazard Recognition, PPE Selection, Procedure Sequencing (accessible tap-to-order + drag-and-drop), MCQ, Scenario decisions, True/False.
  - Persistent interrupted-session resume, attempt history, time tracking, localized feedback explanations, competency breakdown result screen.
- **Exit Gate:** Automated unit tests confirm scoring accuracy, randomization reproducibility, resume integrity, pass-threshold enforcement, and zero certificate issuance without passing.

---

## Phase 7 — Cryptographic QR Certification & Verifier
- **Deliverables:**
  - Shared canonical payload serializer & signing/verification library (TypeScript + C# spec/implementation) supporting `ES256` (Android Keystore-compatible) and `Ed25519`.
  - Device enrollment & public-key provisioning workflow.
  - Offline certificate issuance, localized printable certificate layouts (`en`, `hi`, `sat`), QR generation & scanning verifier inside Admin Dashboard.
  - Tamper detection, expiry detection, revocation checking, duplicate detection.
- **Exit Gate:** Automated crypto test suite passes: valid verifies, modified payload fails, wrong key fails, expired flagged, revoked flagged, duplicate caught.

---

## Phase 8 — Backend API, Database & Synchronization
- **Deliverables:**
  - Node.js/TypeScript API service (Fastify/Express) implementing `backend/api/openapi.yaml` against PostgreSQL (via Docker Compose or Supabase).
  - Argon2id/scrypt auth, JWT + rotating refresh tokens, RBAC middleware, Zod input validation.
  - Idempotent batch `/sync/push` and `/sync/pull` endpoints + server-side assessment score re-validation + `audit_logs` + certificate revocation endpoints.
  - Wire Admin Dashboard directly to live backend APIs.
- **Exit Gate:** Integration tests pass against real PostgreSQL: login/RBAC, worker CRUD, offline sync replay idempotency, conflict resolution, server score tampering rejection, real dashboard analytics reflecting DB rows.

---

## Phase 9 — Hardening, Optimization & Release Verification
- **Deliverables:**
  - Performance audit (SQL query plans, pagination, bundle splitting, asset compression budgets).
  - Security checklist review (OWASP API basics, CORS, headers, rate limits, secret scan).
  - Full automated E2E/integration test pass + real-device QA checklist execution on supported Android 10+ phones (including non-ARCore fallback device and Santali Ol Chiki glyph verification).
  - Deployment guide, backup/restore verification script, and final acceptance report.
- **Exit Gate:** All Section 14 tests executed with recorded evidence; no unresolved critical defects; unverified physical-device items never claimed as passed.
