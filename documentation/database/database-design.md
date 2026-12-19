# Database Design & Entity-Relationship Specification

Canonical PostgreSQL DDL: [`backend/migrations/0001_initial_schema.sql`](../../backend/migrations/0001_initial_schema.sql)  
Reference Seed: [`backend/migrations/0002_seed_reference_data.sql`](../../backend/migrations/0002_seed_reference_data.sql)  
Mobile Offline SQLite DDL: [`backend/database/sqlite_schema.sql`](../../backend/database/sqlite_schema.sql)

---

## 1. Entity-Relationship Diagram (PostgreSQL)

```mermaid
erDiagram
    organizations ||--o{ users : "employs"
    admin_roles ||--o{ users : "grants"
    organizations ||--o{ workers : "tracks"
    organizations ||--o{ signing_devices : "provisions"
    organizations ||--o{ trusted_public_keys : "owns"
    signing_devices ||--o{ trusted_public_keys : "binds"

    training_modules ||--o{ training_content : "localized_as"
    training_modules ||--o{ assessments : "assessed_by"
    assessments ||--o{ assessment_questions : "contains"

    workers ||--o{ training_progress : "progresses"
    training_modules ||--o{ training_progress : "tracks"

    workers ||--o{ assessment_attempts : "submits"
    assessments ||--o{ assessment_attempts : "evaluated_by"
    training_modules ||--o{ assessment_attempts : "measures"
    signing_devices ||--o{ assessment_attempts : "captured_on"

    workers ||--o{ certificates : "earned"
    training_modules ||--o{ certificates : "certifies"
    assessment_attempts ||--|| certificates : "qualifies"
    trusted_public_keys ||--o{ certificates : "verifies"
    certificates ||--o| revoked_certificates : "revoked_by"

    signing_devices ||--o{ sync_events : "uploads"
    organizations ||--o{ audit_logs : "records"
```

---

## 2. Entity Dictionary (16 Core Entities)

| # | Table | Purpose | Key Constraints |
| --- | --- | --- | --- |
| 1 | `organizations` | Industrial employer / tenant boundary | `UNIQUE(code)`, locale check |
| 2 | `admin_roles` | RBAC role definitions & JSON permissions | `UNIQUE(code)` |
| 3 | `users` | Admin/trainer/auditor accounts (password hashes only) | `UNIQUE(email)`, FK `role_id` |
| 4 | `workers` | Minimal worker profile (no cloud login needed) | `UNIQUE(organization_id, worker_code)` |
| 5 | `training_modules` | Mandatory modules (`FIRE_SAFETY_01`, `GAS_CONFINED_02`) | `UNIQUE(code)`, `passing_score_pct` check |
| 6 | `training_content` | Versioned localized text/steps + review sign-off | `UNIQUE(module_id, content_version, locale)` |
| 7 | `assessments` | Versioned exam rules bound to module | `UNIQUE(module_id, version)` |
| 8 | `assessment_questions` | Authoritative scoring definitions & explanations | `UNIQUE(assessment_id, question_code)`, competency check |
| 9 | `signing_devices` | Provisioned Android field devices & HSM metadata | `UNIQUE(device_code)`, status lifecycle |
| 10 | `trusted_public_keys` | SPKI public keys ONLY (never private keys) | `UNIQUE(key_id)`, `UNIQUE(key_fingerprint)`, `alg` check |
| 11 | `assessment_attempts` | Append-only attempts storing raw responses + server re-score | `UNIQUE(worker_id, module_id, attempt_number)` |
| 12 | `training_progress` | Current per-worker module progress (monotonic merge) | `UNIQUE(worker_id, module_id)` |
| 13 | `certificates` | Signed certificate artifacts + snapshots | `UNIQUE(certificate_code)`, `UNIQUE(attempt_id)`, `UNIQUE(payload_sha256)` |
| 14 | `revoked_certificates` | Append-only revocation ledger | `UNIQUE(certificate_id)`, `UNIQUE(certificate_code)` |
| 15 | `sync_events` | Server-side idempotency & sync processing log | `UNIQUE(signing_device_id, idempotency_key)` |
| 16 | `audit_logs` | Immutable security, admin, and compliance audit trail | Indexed by `(organization_id, created_at)` and target |

---

## 3. PostgreSQL vs. Mobile SQLite Parity

| Server Table | Mobile SQLite Table | Notes |
| --- | --- | --- |
| `workers` | `workers` | Includes local `sync_status` |
| `training_modules` | `training_modules` | Read-only cached bundle |
| `training_content` | `training_content` | Read-only localized JSON + review status |
| `assessments` | `assessments` | Read-only cached config |
| `assessment_questions` | `assessment_questions` | Includes `correct_answer_spec` strictly for offline scoring |
| `training_progress` | `training_progress` | Writes atomically + enqueues `sync_outbox` |
| `assessment_attempts` | `assessment_attempts` | Adds `current_question_index` for mid-exam crash resume |
| `trusted_public_keys` | `trusted_public_keys` | Public keys only for offline QR verification |
| `certificates` | `certificates` | Local offline issuance + server status sync |
| `revoked_certificates` | `revoked_certificates_cache` | Pulled during sync for offline revocation warnings |
| `sync_events` | `sync_outbox` | Client transactional outbox queue |
| *(N/A)* | `local_app_state` | Locale, onboarding flag, font scale, last sync cursor |

---

## 4. Data Integrity, Idempotency & Conflict Rules

1. **Duplicate Sync Protection:** Every outbox event uses a UUIDv4 `idempotency_key`. Replaying the same batch returns `status: "duplicate"` without inserting duplicate rows.
2. **Untrusted Client Scores:** Clients send `raw_responses`, `shuffle_seed`, and `assessment_id`. The backend recomputes `server_score_pct` and `passed_server`. If a discrepancy exceeds `0.01`, the attempt is flagged `validation_status = 'score_mismatch'`, written to `audit_logs`, and any offline provisional certificate moves to `pending_verification` (never silently trusted).
3. **Monotonic Progress Merge:** A module marked `module_completed` or `certified` on the server is never downgraded by a stale offline event. `completed_steps` merges as a union.
4. **Immutable Issued Certificates:** Issued payload snapshots and signatures cannot be edited in place. Corrections require revoking the old certificate and issuing a replacement.
5. **Backup & Recovery Plan (Phase 8–9):** Daily encrypted `pg_dump` snapshots (or Supabase Point-in-Time Recovery), quarterly restore drill into isolated staging database, 30-day hot backups / 1-year archived compliance backups.
