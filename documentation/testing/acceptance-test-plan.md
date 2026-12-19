# Final Acceptance Test Plan (Section 14 Traceability)

Status Legend:
- `[VERIFIED LOCAL]` — Passed automated/local check with recorded command/browser evidence
- `[REQUIRES REAL DEVICE]` — Cannot be claimed without physical Android 10+ / ARCore hardware
- `[REQUIRES POSTGRES]` — Requires a running PostgreSQL 15+ / Supabase instance
- `[PENDING REVIEW]` — Requires qualified human safety & linguistic sign-off

---

## A. Mobile Application Tests

| ID | Requirement | Status | Evidence / Notes |
| --- | --- | --- | --- |
| MOB-01 | Installs on supported Android 10+ devices | `[REQUIRES REAL DEVICE]` | `AndroidManifest.xml` & Unity `2022.3.48f1` manifest ready; Unity + Android SDK not installed on this host |
| MOB-02 | Worker can onboard and train fully offline | `[VERIFIED LOCAL]` (SQLite) / `[REQUIRES REAL DEVICE]` | Offline onboarding & SQLite restart persistence verified via `mobile-app/verify_phase3.py` |
| MOB-03 | Language switching works across all screens (`en`/`hi`/`sat`) | `[VERIFIED LOCAL]` (Catalogs) / `[REQUIRES REAL DEVICE]` | 81 keys verified with 100% parity across `en`, `hi`, `sat`; `LocalizationService.cs` implemented |
| MOB-04 | Both modules (`FIRE_SAFETY_01`, `GAS_CONFINED_02`) can be completed | `[VERIFIED LOCAL]` (Rules) / `[REQUIRES REAL DEVICE]` | Scenario rules & state machines verified via `verify_phase4.py` and `verify_phase5.py` |
| MOB-05 | AR objects place & respond to interaction on horizontal plane | `[REQUIRES REAL DEVICE]` | `ArPlanePlacementPresenter.cs` implemented; live ARCore tracking requires physical device |
| MOB-06 | Interactive 3D fallback works on non-ARCore devices | `[REQUIRES REAL DEVICE]` | `Fallback3DPresenter.cs` + `AndroidManifest.xml` (`ar` optional) implemented |
| MOB-07 | Practical assessments calculate accurate scores & explanations | `[VERIFIED LOCAL]` | 4/4 unit tests pass in `backend/assessments/engine.test.mjs` |
| MOB-08 | Progress & interrupted assessment resume survive restart | `[VERIFIED LOCAL]` (SQLite) / `[REQUIRES REAL DEVICE]` | File-backed SQLite cold-restart test passed; `AssessmentEngine.cs` persists `local_draft` |
| MOB-09 | Certificate generates offline using provisioned device key | `[VERIFIED LOCAL]` (Crypto) / `[REQUIRES REAL DEVICE]` | `OfflineCertificationService.cs` + `sv1Crypto.mjs` verified; Android Keystore requires device |

## B. Certification Tests

| ID | Requirement | Status | Evidence / Notes |
| --- | --- | --- | --- |
| CERT-01 | Valid certificate signature verifies offline & online | `[VERIFIED LOCAL]` | `ES256` & `Ed25519` verified in `crypto.test.mjs` & `server.test.mjs` |
| CERT-02 | Modified payload fails signature verification | `[VERIFIED LOCAL]` | Verified in `crypto.test.mjs` |
| CERT-03 | Invalid/malformed or unknown-key certificate is rejected | `[VERIFIED LOCAL]` | Verified in `crypto.test.mjs` |
| CERT-04 | Expired certificate is detected and labeled | `[VERIFIED LOCAL]` | Verified in `crypto.test.mjs` |
| CERT-05 | Revoked certificate is identified when revocation data is available | `[VERIFIED LOCAL]` | Verified in `crypto.test.mjs` & `server.test.mjs` |
| CERT-06 | QR code scans reliably in printed & screen forms | `[REQUIRES REAL DEVICE]` | Payload kept `< 550` bytes; camera QR scanning requires device |

## C. Admin Dashboard & Sync Tests

| ID | Requirement | Status | Evidence / Notes |
| --- | --- | --- | --- |
| DASH-01 | Admin login, RBAC enforcement, refresh & logout work | `[VERIFIED LOCAL]` | Login + 403 RBAC check verified in `backend/api/server.test.mjs` |
| DASH-02 | Worker management, filters, empty states & CSV export work | `[VERIFIED LOCAL]` | UI built & browser-verified; API CRUD in `server.mjs` |
| DASH-03 | Analytics & KPIs use real records (zero fake stats) | `[VERIFIED LOCAL]` | Verified in `OverviewPage` (`—` when disconnected) and `server.test.mjs` (`0` -> `50%`) |
| DASH-04 | Certificate verification & revocation update live status | `[VERIFIED LOCAL]` | Verified in `server.test.mjs` (`/certificates/:id/revoke` -> `/verify` returns `revoked`) |
| DASH-05 | Offline records synchronize accurately on reconnect | `[VERIFIED LOCAL]` | Verified in `server.test.mjs` (`/sync/push`) |
| DASH-06 | Duplicate synchronization does not create duplicate records | `[VERIFIED LOCAL]` | Replaying batch returns `duplicate` for all events (`server.test.mjs`) |
| DASH-07 | Tampered client assessment score is flagged by server | `[VERIFIED LOCAL]` | Returns `score_mismatch` + `audit_logs` alert (`server.test.mjs`) |
| DB-PG | PostgreSQL migrations execute against Postgres 15+ | `[REQUIRES POSTGRES]` | Static DDL verified (`verify_schemas.py`); Docker daemon was not running on host |

## D. Language & Safety Content Tests

| ID | Requirement | Status | Evidence / Notes |
| --- | --- | --- | --- |
| LANG-01 | Hindi displays correctly with Devanagari shaping | `[VERIFIED LOCAL]` (Web) / `[REQUIRES REAL DEVICE]` (Android) | Browser QA passed on `127.0.0.1:4173`; Android TMP shaping requires physical device |
| LANG-02 | Santali displays correctly in Ol Chiki script (`U+1C50–U+1C7F`) | `[VERIFIED LOCAL]` (Web) / `[REQUIRES REAL DEVICE]` (Android) | Browser QA passed on `127.0.0.1:4173`; Android Ol Chiki rendering requires physical device |
| LANG-03 | Zero missing translation keys in critical workflows | `[VERIFIED LOCAL]` | 81/81 keys verified in `verify_phase3.py` / `verify_phase4.py` / `verify_phase5.py` |
| LANG-04 | Safety & language reviewers sign off operational content | `[PENDING REVIEW]` | `hi` and `sat` remain explicitly tagged `pending_review` |
