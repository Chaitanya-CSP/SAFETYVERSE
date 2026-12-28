# Security, Privacy & RBAC Architecture

---

## 1. Threat Model Summary

| Threat | Mitigation |
| --- | --- |
| Master private key extracted from Android APK | Intended design: no master keys in client; device-specific non-exportable Keystore keys (`ES256`) with public keys provisioned by an administrator. **The current repository does not yet implement or verify Android Keystore key generation or proof-of-possession.** |
| Forged/modified QR certificate | Asymmetric cryptographic signature verification (`SV1` envelope) against `trusted_public_keys`; tamper detection fails closed |
| Client-side assessment score manipulation | Offline scores are provisional; server recomputes score authoritatively from `raw_responses` and `assessment_questions` on sync |
| Replay / duplicate offline sync | Per-device UUIDv4 `idempotency_key` and duplicate handling are implemented. **Request-level device signature verification and nonce/timestamp replay protection are not yet implemented in the current `/sync/push` API route.** |
| Lost/stolen field device issuing fraudulent certs | Admin revokes `signing_devices` & `trusted_public_keys` entry; certs flagged `pending_verification` / `revoked` |
| Unauthorized cross-org dashboard access | Every query scoped by authenticated user's `organization_id` + RBAC permission middleware (and Postgres RLS when deployed on Supabase) |
| Injection / malformed API payloads | Parameterized SQL queries only; strict Zod schema validation; JSON body size limits; CORS allowlist |
| Brute-force admin login | Password hashing and 15-minute JWT access tokens are implemented. **Login rate limiting and rotating HttpOnly refresh-cookie flow are not yet verified in the current API implementation**; treat these as open hardening work. |

---

## 2. Role-Based Access Control (RBAC) Matrix

| Permission | `super_admin` | `org_admin` | `safety_officer` | `auditor` |
| --- | :---: | :---: | :---: | :---: |
| `org:manage` | Yes | No | No | No |
| `users:manage` | Yes | No | No | No |
| `devices:manage` | Yes | Yes | No | No |
| `keys:manage` | Yes | No | No | No |
| `workers:manage` (create/edit/archive) | Yes | Yes | Read/Write* | Read only |
| `training:manage` | Yes | Yes | Read only | Read only |
| `certificates:read` | Yes | Yes | Yes | Yes |
| `certificates:verify` | Yes | Yes | Yes | Yes |
| `certificates:revoke` | Yes | Yes | No | No |
| `analytics:read` | Yes | Yes | Yes | Yes |
| `audit:read` | Yes | Yes | No | Yes |

*\*`safety_officer` receives `workers:read` and `workers:write` (no destructive delete/archive).*

---

## 3. Data Minimization & Privacy Principles

- **Minimal worker data:** Store only `worker_code`, `full_name`, `department`, `site_location`, `job_role`, `preferred_locale`, and training/assessment/certificate records. Do **not** collect Aadhaar/national ID numbers, phone numbers, home addresses, biometric templates, or raw camera video.
- **Camera permission UX:**
  - Before invoking Android's OS camera permission dialog, show a plain-language localized screen explaining:
    1. The camera is used **only locally on the phone** to detect a flat surface and place virtual training objects.
    2. **No photos or videos are recorded, stored, or uploaded.**
    3. Workers who decline camera permission can still complete the full module using **Interactive 3D Mode**.
- **Data retention baseline (configurable per jurisdiction/policy):**
  - Active certificates & assessment records: retained for validity period + statutory compliance window.
  - `sync_events`: 365 days default (`SYNC_EVENT_RETENTION_DAYS`).
  - `audit_logs`: 1,095 days (3 years) default (`AUDIT_LOG_RETENTION_DAYS`).
  - Archived worker profiles: anonymized/purged per organization retention policy.
- **Local storage hygiene:** SQLite database resides in app-private internal storage (never public external storage). Optional SQLCipher encryption documented for high-security deployments.

---

## 4. Security Hygiene Rules for Development

- Never commit `.env`, `.pem`, `.key`, `.jks`, `.keystore`, or service-role keys (enforced in `.gitignore`).
- Never log passwords, JWTs, refresh tokens, or raw signing material.
- Record all sensitive administrative mutations (`worker.created`, `worker.updated`, `cert.revoked`, `device.approved`, `device.revoked`, `auth.login_failed`, `sync.score_mismatch`) in `audit_logs`.
- Public verifier endpoints expose **only** minimum verification fields (status, certificate code, masked/display worker name per policy, module title, issue/expiry date, signature validation status)—never internal UUIDs or unrelated org data.


## 5. Verified implementation gaps (recruiter and deployment disclosure)

The architecture above describes intended controls; the following items must not be presented as completed until code and tests prove them:

- The current `POST /sync/push` route accepts a `deviceCode`, looks up an active device, and processes events. It does not currently verify a request signature using that device's registered public key, nor does it require a device bearer token. A device code is not proof of possession.
- The current `GET /sync/pull` route is public. It returns module data, active public verification keys, and certificate revocation metadata. It must remain restricted to non-personal data, and its intended public access should be an explicit product decision.
- Login and sync rate limiting are not currently implemented in the API server. Add bounded, observable limits before production exposure; a per-process in-memory limiter alone is not sufficient for multi-instance deployments.
- The documented refresh-cookie rotation flow is not present in the current API route implementation; login currently returns a short-lived access token only.
- Device request authentication must be implemented together with the Unity client and covered by integration tests for valid signatures, invalid signatures, revoked devices, replayed requests, and offline retry behaviour.
