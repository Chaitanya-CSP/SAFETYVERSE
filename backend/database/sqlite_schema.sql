-- =============================================================================
-- SAFETYVERSE — Mobile Offline SQLite Schema (Android 10+ / Unity)
-- Enables full offline onboarding, training, assessment resume, progress,
-- offline certificate issuance (device key), offline QR verification, and
-- transactional outbox synchronization.
--
-- Enable foreign keys on EVERY connection:
--   PRAGMA foreign_keys = ON;
--   PRAGMA journal_mode = WAL;
--   PRAGMA synchronous = NORMAL;
-- =============================================================================

PRAGMA foreign_keys = ON;

-- Key-value local device & session configuration (NO private keys stored here!)
CREATE TABLE IF NOT EXISTS local_app_state (
    key                 TEXT PRIMARY KEY,
    value               TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);

-- Local worker profile (supports offline onboarding without cloud account)
CREATE TABLE IF NOT EXISTS workers (
    id                  TEXT PRIMARY KEY,
    organization_id     TEXT NOT NULL,
    worker_code         TEXT NOT NULL,
    full_name           TEXT NOT NULL,
    department          TEXT,
    site_location       TEXT,
    job_role            TEXT,
    preferred_locale    TEXT NOT NULL DEFAULT 'en'
                        CHECK (preferred_locale IN ('en', 'hi', 'sat')),
    employment_status   TEXT NOT NULL DEFAULT 'active'
                        CHECK (employment_status IN ('active', 'inactive', 'suspended', 'archived')),
    client_updated_at   TEXT NOT NULL,
    sync_status         TEXT NOT NULL DEFAULT 'pending'
                        CHECK (sync_status IN ('local_only', 'pending', 'synced', 'conflict')),
    UNIQUE (organization_id, worker_code)
);

-- Cached training modules from bundle / last sync
CREATE TABLE IF NOT EXISTS training_modules (
    id                  TEXT PRIMARY KEY,
    code                TEXT NOT NULL UNIQUE,
    module_number       INTEGER NOT NULL UNIQUE CHECK (module_number > 0),
    slug                TEXT NOT NULL UNIQUE,
    default_title       TEXT NOT NULL,
    difficulty          TEXT NOT NULL CHECK (difficulty IN ('foundational', 'standard', 'advanced')),
    estimated_minutes   INTEGER NOT NULL CHECK (estimated_minutes > 0),
    is_mandatory        INTEGER NOT NULL DEFAULT 1 CHECK (is_mandatory IN (0, 1)),
    active_version      INTEGER NOT NULL DEFAULT 1 CHECK (active_version > 0),
    passing_score_pct   REAL NOT NULL DEFAULT 80.0 CHECK (passing_score_pct > 0 AND passing_score_pct <= 100),
    cert_validity_days  INTEGER NOT NULL DEFAULT 365 CHECK (cert_validity_days > 0),
    status              TEXT NOT NULL CHECK (status IN ('draft', 'under_review', 'published', 'deprecated'))
);

-- Cached localized content bundles (en, hi, sat)
CREATE TABLE IF NOT EXISTS training_content (
    id                  TEXT PRIMARY KEY,
    module_id           TEXT NOT NULL REFERENCES training_modules(id) ON DELETE CASCADE,
    content_version     INTEGER NOT NULL CHECK (content_version > 0),
    locale              TEXT NOT NULL CHECK (locale IN ('en', 'hi', 'sat')),
    title               TEXT NOT NULL,
    summary             TEXT,
    learning_objectives TEXT NOT NULL DEFAULT '[]',
    scenario_payload    TEXT NOT NULL DEFAULT '{}',
    audio_manifest      TEXT NOT NULL DEFAULT '{}',
    translation_status  TEXT NOT NULL CHECK (translation_status IN ('draft', 'pending_review', 'approved', 'rejected')),
    UNIQUE (module_id, content_version, locale)
);

-- Cached assessment definitions
CREATE TABLE IF NOT EXISTS assessments (
    id                  TEXT PRIMARY KEY,
    module_id           TEXT NOT NULL REFERENCES training_modules(id) ON DELETE CASCADE,
    version             INTEGER NOT NULL CHECK (version > 0),
    passing_score_pct   REAL NOT NULL DEFAULT 80.0 CHECK (passing_score_pct > 0 AND passing_score_pct <= 100),
    time_limit_seconds  INTEGER CHECK (time_limit_seconds IS NULL OR time_limit_seconds > 0),
    randomize_questions INTEGER NOT NULL DEFAULT 1 CHECK (randomize_questions IN (0, 1)),
    randomize_options   INTEGER NOT NULL DEFAULT 1 CHECK (randomize_options IN (0, 1)),
    is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    UNIQUE (module_id, version)
);

-- Cached assessment questions (authoritative for offline scoring)
CREATE TABLE IF NOT EXISTS assessment_questions (
    id                  TEXT PRIMARY KEY,
    assessment_id       TEXT NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    question_code       TEXT NOT NULL,
    competency          TEXT NOT NULL CHECK (competency IN ('hazard_recognition', 'ppe_selection', 'procedure_sequencing')),
    question_type       TEXT NOT NULL CHECK (question_type IN (
                            'multiple_choice',
                            'image_hazard_identification',
                            'scenario_decision',
                            'ppe_selection',
                            'procedure_ordering',
                            'true_false'
                        )),
    points              REAL NOT NULL DEFAULT 1.0 CHECK (points > 0),
    is_critical         INTEGER NOT NULL DEFAULT 0 CHECK (is_critical IN (0, 1)),
    media_asset_key     TEXT,
    prompt_i18n         TEXT NOT NULL,
    options_i18n        TEXT NOT NULL DEFAULT '[]',
    correct_answer_spec TEXT NOT NULL,
    explanation_i18n    TEXT NOT NULL,
    display_order       INTEGER NOT NULL DEFAULT 0,
    is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    UNIQUE (assessment_id, question_code)
);

-- Persistent progress & resume checkpoints
CREATE TABLE IF NOT EXISTS training_progress (
    id                  TEXT PRIMARY KEY,
    worker_id           TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    organization_id     TEXT NOT NULL,
    module_id           TEXT NOT NULL REFERENCES training_modules(id) ON DELETE RESTRICT,
    content_version     INTEGER NOT NULL DEFAULT 1,
    delivery_mode       TEXT NOT NULL DEFAULT 'ar' CHECK (delivery_mode IN ('ar', 'fallback_3d', 'mixed')),
    status              TEXT NOT NULL DEFAULT 'not_started'
                        CHECK (status IN ('not_started', 'in_progress', 'module_completed', 'certified')),
    completion_pct      REAL NOT NULL DEFAULT 0.0 CHECK (completion_pct >= 0 AND completion_pct <= 100),
    completed_steps     TEXT NOT NULL DEFAULT '[]',
    best_score_pct      REAL CHECK (best_score_pct IS NULL OR (best_score_pct >= 0 AND best_score_pct <= 100)),
    last_attempt_id     TEXT,
    started_at          TEXT,
    completed_at        TEXT,
    client_updated_at   TEXT NOT NULL,
    sync_status         TEXT NOT NULL DEFAULT 'pending'
                        CHECK (sync_status IN ('local_only', 'pending', 'synced', 'conflict')),
    UNIQUE (worker_id, module_id)
);

-- Interrupted/completed assessment attempts (auto-saved after every answer)
CREATE TABLE IF NOT EXISTS assessment_attempts (
    id                      TEXT PRIMARY KEY,
    worker_id               TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    organization_id         TEXT NOT NULL,
    module_id               TEXT NOT NULL REFERENCES training_modules(id) ON DELETE RESTRICT,
    assessment_id           TEXT NOT NULL REFERENCES assessments(id) ON DELETE RESTRICT,
    attempt_number          INTEGER NOT NULL CHECK (attempt_number > 0),
    shuffle_seed            TEXT NOT NULL,
    locale_used             TEXT NOT NULL CHECK (locale_used IN ('en', 'hi', 'sat')),
    current_question_index  INTEGER NOT NULL DEFAULT 0 CHECK (current_question_index >= 0),
    raw_responses           TEXT NOT NULL DEFAULT '[]',
    client_score_pct        REAL CHECK (client_score_pct IS NULL OR (client_score_pct >= 0 AND client_score_pct <= 100)),
    server_score_pct        REAL CHECK (server_score_pct IS NULL OR (server_score_pct >= 0 AND server_score_pct <= 100)),
    correct_count           INTEGER NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
    incorrect_count         INTEGER NOT NULL DEFAULT 0 CHECK (incorrect_count >= 0),
    competency_breakdown    TEXT NOT NULL DEFAULT '{}',
    passed_client           INTEGER CHECK (passed_client IS NULL OR passed_client IN (0, 1)),
    passed_server           INTEGER CHECK (passed_server IS NULL OR passed_server IN (0, 1)),
    validation_status       TEXT NOT NULL DEFAULT 'local_draft'
                            CHECK (validation_status IN ('local_draft', 'pending_validation', 'verified', 'score_mismatch', 'rejected')),
    started_at              TEXT NOT NULL,
    completed_at            TEXT,
    duration_seconds        INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
    sync_status             TEXT NOT NULL DEFAULT 'pending'
                            CHECK (sync_status IN ('local_only', 'pending', 'synced', 'conflict')),
    UNIQUE (worker_id, module_id, attempt_number)
);

-- Cached trusted public keys for offline QR signature verification
CREATE TABLE IF NOT EXISTS trusted_public_keys (
    id                  TEXT PRIMARY KEY,
    key_id              TEXT NOT NULL UNIQUE,
    key_scope           TEXT NOT NULL CHECK (key_scope IN ('root_issuer', 'device_issuer')),
    algorithm           TEXT NOT NULL CHECK (algorithm IN ('ES256', 'Ed25519')),
    public_key_spki_b64 TEXT NOT NULL,
    key_fingerprint     TEXT NOT NULL UNIQUE,
    status              TEXT NOT NULL CHECK (status IN ('active', 'rotating', 'expired', 'revoked')),
    valid_from          TEXT NOT NULL,
    valid_until         TEXT NOT NULL
);

-- Locally issued or synced certificates
CREATE TABLE IF NOT EXISTS certificates (
    id                      TEXT PRIMARY KEY,
    certificate_code        TEXT NOT NULL UNIQUE,
    organization_id         TEXT NOT NULL,
    worker_id               TEXT NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    module_id               TEXT NOT NULL REFERENCES training_modules(id) ON DELETE RESTRICT,
    attempt_id              TEXT NOT NULL UNIQUE REFERENCES assessment_attempts(id) ON DELETE RESTRICT,
    trusted_key_id          TEXT NOT NULL REFERENCES trusted_public_keys(key_id) ON DELETE RESTRICT,
    issuer_identity         TEXT NOT NULL,
    worker_name_snapshot    TEXT NOT NULL,
    worker_code_snapshot    TEXT NOT NULL,
    org_name_snapshot       TEXT NOT NULL,
    module_title_snapshot   TEXT NOT NULL,
    assessment_score_pct    REAL NOT NULL CHECK (assessment_score_pct >= 0 AND assessment_score_pct <= 100),
    locale_issued           TEXT NOT NULL CHECK (locale_issued IN ('en', 'hi', 'sat')),
    issued_at               TEXT NOT NULL,
    expires_at              TEXT NOT NULL,
    signature_algorithm     TEXT NOT NULL CHECK (signature_algorithm IN ('ES256', 'Ed25519')),
    signed_payload_canonical TEXT NOT NULL,
    signature_b64url        TEXT NOT NULL,
    payload_sha256          TEXT NOT NULL UNIQUE,
    issuance_origin         TEXT NOT NULL CHECK (issuance_origin IN ('offline_device', 'online_server')),
    status                  TEXT NOT NULL DEFAULT 'pending_verification'
                            CHECK (status IN ('active', 'pending_verification', 'expired', 'revoked', 'superseded')),
    sync_status             TEXT NOT NULL DEFAULT 'pending'
                            CHECK (sync_status IN ('local_only', 'pending', 'synced', 'conflict'))
);

-- Cached revocation list pulled during sync for offline warning checks
CREATE TABLE IF NOT EXISTS revoked_certificates_cache (
    certificate_code    TEXT PRIMARY KEY,
    reason_code         TEXT NOT NULL,
    revoked_at          TEXT NOT NULL
);

-- Transactional outbox queue (guaranteed at-least-once upload; server deduplicates)
CREATE TABLE IF NOT EXISTS sync_outbox (
    id                  TEXT PRIMARY KEY,
    idempotency_key     TEXT NOT NULL UNIQUE,
    event_type          TEXT NOT NULL CHECK (event_type IN (
                            'worker_upserted',
                            'progress_updated',
                            'attempt_submitted',
                            'certificate_issued'
                        )),
    entity_type         TEXT NOT NULL,
    entity_id           TEXT NOT NULL,
    payload_json        TEXT NOT NULL,
    retry_count         INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    next_retry_at       TEXT,
    last_error          TEXT,
    status              TEXT NOT NULL DEFAULT 'queued'
                        CHECK (status IN ('queued', 'in_flight', 'acknowledged', 'failed_permanent')),
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_local_progress_worker ON training_progress (worker_id, status);
CREATE INDEX IF NOT EXISTS idx_local_attempts_worker ON assessment_attempts (worker_id, module_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_local_certs_worker ON certificates (worker_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_local_outbox_status ON sync_outbox (status, next_retry_at);
