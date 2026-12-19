# SAFETYVERSE

**Learn safely. Practise virtually. Work confidently.**

Offline-first mobile AR vocational safety training, practical competency assessment, and cryptographically signed QR certification platform with an industrial workforce administration dashboard.

> **Important Safety Notice:** SAFETYVERSE supplements occupational safety education. It does **not** replace mandatory physical safety training, live drills, workplace authorization, permit-to-work systems, competent supervision, or legally required certification.

---

## Current Status: Phases 1–9 Complete (Local Build & Automated Verification Passed)

| Layer | Status | Notes |
| --- | --- | --- |
| Architecture, Schemas & OpenAPI 3.1 | Verified Local | 16 Postgres entities, 12 SQLite tables, 18 OpenAPI paths (`verify_schemas.py` passed) |
| Admin Dashboard (`admin-dashboard/`) | Verified Local | React 19 + TypeScript + Tailwind v4 + Recharts (`tsc`, `vite build`, browser QA passed) |
| Backend API, Auth, RBAC & Sync (`backend/`) | Verified Local | 8/8 automated tests passed (assessments, `ES256`/`Ed25519` QR, E2E sync, score-mismatch, revocation) |
| Mobile App (`mobile-app/UnityProject/`) | Source & Tests Complete | 81-key `en`/`hi`/`sat` parity & offline SQLite restart verified; **APK build & ARCore require Unity + Android SDK + real Android 10+ device** |
| PostgreSQL Live Migration | Pending Runtime | Ready in `backend/migrations/`; Docker daemon was not running on host |

---

## Repository Layout

```text
SAFETYVERSE/
  mobile-app/
    UnityProject/
      Assets/
        Scenes/
        Scripts/
        AR/
        TrainingModules/
          FireSafety/
          GasLeakConfinedSpace/
        Localization/
          en/
          hi/
          sat/
        Database/
        Certification/
        Android/
  admin-dashboard/
    src/
      components/
      pages/
      layouts/
      hooks/
      services/
      types/
      charts/
      styles/
  backend/
    database/
    migrations/
    api/
    authentication/
    synchronization/
    certification/
  documentation/
    architecture/
    database/
    API/
    testing/
    deployment/
    safety-content/
    certification/
    security/
```

*Note:* `Assets/` is placed inside `UnityProject/` to match Unity's required project layout so the project opens cleanly in Unity Hub without relocation.

---

## Documentation Index

- [System Architecture & Technical Feasibility](documentation/architecture/system-architecture.md)
- [Phased Implementation Plan (Phases 1–9)](documentation/architecture/implementation-plan.md)
- [Database Design & ER Diagram](documentation/database/database-design.md)
- [API & Synchronization Specification](documentation/API/api-specification.md)
- [OpenAPI 3.1 Contract](backend/api/openapi.yaml)
- [QR Certification & Offline Signing Spec](documentation/certification/qr-certification-spec.md)
- [Security, Privacy & RBAC Architecture](documentation/security/security-and-privacy.md)
- [Safety Content & Localization Review Protocol](documentation/safety-content/module-specifications.md)
- [Environment Setup & Deployment Guide](documentation/deployment/environment-and-setup.md)
- [Final Acceptance Test Plan](documentation/testing/acceptance-test-plan.md)

---

## Quick Verification (Phase 1–9)

```powershell
# 1. Verify SQLite offline schema, PostgreSQL DDL, and OpenAPI 3.1 contract
python backend/database/verify_schemas.py

# 2. Verify mobile localization parity (81 keys across en/hi/sat) & offline SQLite restart
python mobile-app/verify_phase3.py
python mobile-app/verify_phase4.py
python mobile-app/verify_phase5.py

# 3. Run backend assessment, ES256/Ed25519 crypto, and E2E API integration tests
npm test --prefix backend

# 4. Type-check and build the Admin Dashboard
npm run typecheck --prefix admin-dashboard
npm run build --prefix admin-dashboard
```

---

## Setup & Run Instructions (Local & Cloud)

### Local Setup (PostgreSQL + Backend API + Admin Dashboard)
1. **Start PostgreSQL 16 (Docker)** and apply migrations:
   ```powershell
   docker run --name safetyverse-pg -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=localdevpassword -e POSTGRES_DB=safetyverse -p 5432:5432 -d postgres:16-alpine
   Get-Content backend/migrations/0001_initial_schema.sql -Raw | docker exec -i safetyverse-pg psql -U postgres -d safetyverse
   Get-Content backend/migrations/0002_seed_reference_data.sql -Raw | docker exec -i safetyverse-pg psql -U postgres -d safetyverse
   ```
2. **Install & start Backend API (`http://127.0.0.1:4000/api/v1`):**
   ```powershell
   cd backend
   npm install
   $env:DATABASE_URL="postgresql://postgres:localdevpassword@localhost:5432/safetyverse"
   node database/bootstrapAdmin.mjs --org-code ORG01 --org-name "My Industrial Plant" --email admin@plant.local --name "Plant Safety Admin" --password "ChangeMe123!"
   npm start
   ```
3. **Install & start Admin Dashboard (`http://localhost:5173`):**
   ```powershell
   cd admin-dashboard
   npm install
   npm run dev
   ```

### Cloud Deployment (Supabase + Render + Vercel)
- **PostgreSQL (Supabase):** Run `0001_initial_schema.sql` and `0002_seed_reference_data.sql` in the Supabase SQL Editor.
- **Backend (Render Web Service):** Root directory `backend`, Build `npm install`, Start `npm start`, Env vars: `DATABASE_URL`, `AUTH_COOKIE_SECRET`, `CORS_ALLOWED_ORIGINS`.
- **Frontend (Vercel):** Root directory `admin-dashboard`, Build `npm run build`, Output `dist`, Env var: `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1`.

---

## Acknowledgements

- Occupational safety standards & emergency response principles informed by industrial fire safety and confined-space entry guidelines (alarm-first evacuation, LOTO isolation, Permit-to-Work, and no-untrained-rescue protocols).
- Typography: [Inter](https://fonts.google.com/specimen/Inter), [Noto Sans Devanagari](https://fonts.google.com/noto/specimen/Noto+Sans+Devanagari), and [Noto Sans Ol Chiki](https://fonts.google.com/noto/specimen/Noto+Sans+Ol+Chiki) (Google Fonts).
- Open-source ecosystem: React, TypeScript, Tailwind CSS, Recharts, Lucide Icons, Node.js, PostgreSQL, `pg`, `zod`, `qrcode`, and Unity AR Foundation / ARCore.

---

## Key Architectural Principles

1. **Offline-First Reliability:** Training, assessments, scoring, progress, and offline certificate issuance work without network access using SQLite and locally cached assets.
2. **No Hardcoded Secrets or Master Keys:** Device-specific asymmetric keys (`Ed25519`, Android Keystore-backed when available) issue offline certificates. The server stores only public keys and signing-device metadata.
3. **Graceful AR Fallback:** ARCore support is checked at runtime (`ARSession.CheckAvailability`). Unsupported Android 10+ devices automatically run the interactive 3D touch-orbit/inspection fallback with identical learning objectives and assessments.
4. **Honest Safety Pedagogy:** Evacuation, alarm activation, authorization, atmospheric testing, and professional rescue are taught as primary responses. Virtual training never encourages approaching active fires or entering unsafe confined spaces.
5. **No Fake Data:** Reference seed migrations contain only roles, permissions, and module definitions—never invented workers, analytics, testimonials, or partnerships.
