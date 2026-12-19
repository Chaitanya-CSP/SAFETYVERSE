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

## Quick Verification (Phase 1)

From the repository root:

```powershell
# Verify SQLite offline schema, foreign keys, unique constraints, and negative cases
python backend/database/verify_schemas.py
```

---

## Key Architectural Principles

1. **Offline-First Reliability:** Training, assessments, scoring, progress, and offline certificate issuance work without network access using SQLite and locally cached assets.
2. **No Hardcoded Secrets or Master Keys:** Device-specific asymmetric keys (`Ed25519`, Android Keystore-backed when available) issue offline certificates. The server stores only public keys and signing-device metadata.
3. **Graceful AR Fallback:** ARCore support is checked at runtime (`ARSession.CheckAvailability`). Unsupported Android 10+ devices automatically run the interactive 3D touch-orbit/inspection fallback with identical learning objectives and assessments.
4. **Honest Safety Pedagogy:** Evacuation, alarm activation, authorization, atmospheric testing, and professional rescue are taught as primary responses. Virtual training never encourages approaching active fires or entering unsafe confined spaces.
5. **No Fake Data:** Reference seed migrations contain only roles, permissions, and module definitions—never invented workers, analytics, testimonials, or partnerships.
