-- =============================================================================
-- SAFETYVERSE — PostgreSQL Migration 0001: Initial Schema
-- Target: PostgreSQL 15+ (Supabase compatible)
-- Contains all 16 core domain, sync, certification, and audit entities.
-- No fake worker records or invented analytics are included.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger helper
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. organizations
CREATE TABLE organizations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            VARCHAR(40) NOT NULL UNIQUE,
    name            VARCHAR(180) NOT NULL,
    industry_type   VARCHAR(80),
    country_code    CHAR(2) NOT NULL DEFAULT 'IN',
    default_locale  VARCHAR(10) NOT NULL DEFAULT 'en'
                    CHECK (default_locale IN ('en', 'hi', 'sat')),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. admin_roles
CREATE TABLE admin_roles (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            VARCHAR(40) NOT NULL UNIQUE,
    display_name    VARCHAR(80) NOT NULL,
    description     TEXT,
    permissions     JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. users (administrative & trainer accounts; workers do NOT need cloud login)
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE RESTRICT,
    role_id         UUID NOT NULL REFERENCES admin_roles(id) ON DELETE RESTRICT,
    email           VARCHAR(255) NOT NULL UNIQUE,
    full_name       VARCHAR(160) NOT NULL,
    password_hash   TEXT NOT NULL,
    preferred_locale VARCHAR(10) NOT NULL DEFAULT 'en'
                    CHECK (preferred_locale IN ('en', 'hi', 'sat')),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. workers (minimal personal data collection)
CREATE TABLE workers (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    worker_code         VARCHAR(64) NOT NULL,
    full_name           VARCHAR(160) NOT NULL,
    department          VARCHAR(100),
    site_location       VARCHAR(120),
    job_role            VARCHAR(100),
    preferred_locale    VARCHAR(10) NOT NULL DEFAULT 'en'
                        CHECK (preferred_locale IN ('en', 'hi', 'sat')),
    employment_status   VARCHAR(24) NOT NULL DEFAULT 'active'
                        CHECK (employment_status IN ('active', 'inactive', 'suspended', 'archived')),
    client_updated_at   TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, worker_code)
);

-- 5. training_modules
CREATE TABLE training_modules (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                VARCHAR(64) NOT NULL UNIQUE,
    module_number       SMALLINT NOT NULL UNIQUE CHECK (module_number > 0),
    slug                VARCHAR(80) NOT NULL UNIQUE,
    default_title       VARCHAR(180) NOT NULL,
    difficulty          VARCHAR(24) NOT NULL DEFAULT 'standard'
                        CHECK (difficulty IN ('foundational', 'standard', 'advanced')),
    estimated_minutes   SMALLINT NOT NULL CHECK (estimated_minutes > 0),
    is_mandatory        BOOLEAN NOT NULL DEFAULT TRUE,
    active_version      INTEGER NOT NULL DEFAULT 1 CHECK (active_version > 0),
    passing_score_pct   NUMERIC(5,2) NOT NULL DEFAULT 80.00
                        CHECK (passing_score_pct > 0 AND passing_score_pct <= 100),
    cert_validity_days  INTEGER NOT NULL DEFAULT 365 CHECK (cert_validity_days > 0),
    status              VARCHAR(24) NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'under_review', 'published', 'deprecated')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. training_content (versioned localized content & review gate)
CREATE TABLE training_content (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_id           UUID NOT NULL REFERENCES training_modules(id) ON DELETE CASCADE,
    content_version     INTEGER NOT NULL CHECK (content_version > 0),
    locale              VARCHAR(10) NOT NULL CHECK (locale IN ('en', 'hi', 'sat')),
    title               VARCHAR(200) NOT NULL,
    summary             TEXT,
    learning_objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
    scenario_payload    JSONB NOT NULL DEFAULT '{}'::jsonb,
    audio_manifest      JSONB NOT NULL DEFAULT '{}'::jsonb,
    translation_status  VARCHAR(24) NOT NULL DEFAULT 'draft'
                        CHECK (translation_status IN ('draft', 'pending_review', 'approved', 'rejected')),
    safety_reviewer     VARCHAR(160),
    language_reviewer   VARCHAR(160),
    reviewed_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (module_id, content_version, locale)
);

-- 7. assessments (versioned definition bound to module)
CREATE TABLE assessments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_id           UUID NOT NULL REFERENCES training_modules(id) ON DELETE CASCADE,
    version             INTEGER NOT NULL CHECK (version > 0),
    passing_score_pct   NUMERIC(5,2) NOT NULL DEFAULT 80.00
                        CHECK (passing_score_pct > 0 AND passing_score_pct <= 100),
    time_limit_seconds  INTEGER CHECK (time_limit_seconds IS NULL OR time_limit_seconds > 0),
    max_attempts_per_day SMALLINT CHECK (max_attempts_per_day IS NULL OR max_attempts_per_day > 0),
    randomize_questions BOOLEAN NOT NULL DEFAULT TRUE,
    randomize_options   BOOLEAN NOT NULL DEFAULT TRUE,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (module_id, version)
);

-- 8. assessment_questions (authoritative scoring source)
CREATE TABLE assessment_questions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id       UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    question_code       VARCHAR(64) NOT NULL,
    competency          VARCHAR(32) NOT NULL
                        CHECK (competency IN ('hazard_recognition', 'ppe_selection', 'procedure_sequencing')),
    question_type       VARCHAR(32) NOT NULL
                        CHECK (question_type IN (
                            'multiple_choice',
                            'image_hazard_identification',
                            'scenario_decision',
                            'ppe_selection',
                            'procedure_ordering',
                            'true_false'
                        )),
    points              NUMERIC(6,2) NOT NULL DEFAULT 1.00 CHECK (points > 0),
    is_critical         BOOLEAN NOT NULL DEFAULT FALSE,
    media_asset_key     VARCHAR(255),
    prompt_i18n         JSONB NOT NULL,
    options_i18n        JSONB NOT NULL DEFAULT '[]'::jsonb,
    correct_answer_spec JSONB NOT NULL,
    explanation_i18n    JSONB NOT NULL,
    display_order       SMALLINT NOT NULL DEFAULT 0,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (assessment_id, question_code)
);

-- 9. signing_devices (provisioned field devices for offline cert issuance)
CREATE TABLE signing_devices (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    device_code         VARCHAR(80) NOT NULL UNIQUE,
    device_label        VARCHAR(120),
    platform            VARCHAR(32) NOT NULL DEFAULT 'android'
                        CHECK (platform IN ('android', 'server_hsm')),
    os_version          VARCHAR(40),
    arcore_supported    BOOLEAN,
    app_version         VARCHAR(40),
    status              VARCHAR(24) NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'active', 'suspended', 'revoked')),
    last_seen_at        TIMESTAMPTZ,
    provisioned_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    provisioned_at      TIMESTAMPTZ,
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. trusted_public_keys (public keys only — NEVER private keys)
CREATE TABLE trusted_public_keys (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key_id              VARCHAR(64) NOT NULL UNIQUE,
    organization_id     UUID REFERENCES organizations(id) ON DELETE RESTRICT,
    signing_device_id   UUID REFERENCES signing_devices(id) ON DELETE SET NULL,
    key_scope           VARCHAR(24) NOT NULL
                        CHECK (key_scope IN ('root_issuer', 'device_issuer')),
    algorithm           VARCHAR(16) NOT NULL
                        CHECK (algorithm IN ('ES256', 'Ed25519')),
    public_key_spki_b64 TEXT NOT NULL,
    key_fingerprint     CHAR(64) NOT NULL UNIQUE,
    status              VARCHAR(24) NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'rotating', 'expired', 'revoked')),
    valid_from          TIMESTAMPTZ NOT NULL,
    valid_until         TIMESTAMPTZ NOT NULL,
    revoked_at          TIMESTAMPTZ,
    revocation_reason   TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (valid_until > valid_from)
);

-- 11. assessment_attempts (immutable append-only; server re-validates scores)
CREATE TABLE assessment_attempts (
    id                      UUID PRIMARY KEY,
    worker_id               UUID NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    organization_id         UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    module_id               UUID NOT NULL REFERENCES training_modules(id) ON DELETE RESTRICT,
    assessment_id           UUID NOT NULL REFERENCES assessments(id) ON DELETE RESTRICT,
    signing_device_id       UUID REFERENCES signing_devices(id) ON DELETE SET NULL,
    attempt_number          INTEGER NOT NULL CHECK (attempt_number > 0),
    shuffle_seed            VARCHAR(64) NOT NULL,
    locale_used             VARCHAR(10) NOT NULL CHECK (locale_used IN ('en', 'hi', 'sat')),
    raw_responses           JSONB NOT NULL DEFAULT '[]'::jsonb,
    client_score_pct        NUMERIC(5,2) CHECK (client_score_pct IS NULL OR (client_score_pct >= 0 AND client_score_pct <= 100)),
    server_score_pct        NUMERIC(5,2) CHECK (server_score_pct IS NULL OR (server_score_pct >= 0 AND server_score_pct <= 100)),
    correct_count           SMALLINT NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
    incorrect_count         SMALLINT NOT NULL DEFAULT 0 CHECK (incorrect_count >= 0),
    competency_breakdown    JSONB NOT NULL DEFAULT '{}'::jsonb,
    passed_client           BOOLEAN,
    passed_server           BOOLEAN,
    validation_status       VARCHAR(24) NOT NULL DEFAULT 'pending_validation'
                            CHECK (validation_status IN ('pending_validation', 'verified', 'score_mismatch', 'rejected')),
    started_at              TIMESTAMPTZ NOT NULL,
    completed_at            TIMESTAMPTZ,
    duration_seconds        INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
    synced_at               TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (worker_id, module_id, attempt_number)
);

-- 12. training_progress (monotonic merge per worker + module)
CREATE TABLE training_progress (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_id           UUID NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    module_id           UUID NOT NULL REFERENCES training_modules(id) ON DELETE RESTRICT,
    content_version     INTEGER NOT NULL DEFAULT 1,
    delivery_mode       VARCHAR(24) NOT NULL DEFAULT 'ar'
                        CHECK (delivery_mode IN ('ar', 'fallback_3d', 'mixed')),
    status              VARCHAR(24) NOT NULL DEFAULT 'not_started'
                        CHECK (status IN ('not_started', 'in_progress', 'module_completed', 'certified')),
    completion_pct      NUMERIC(5,2) NOT NULL DEFAULT 0.00
                        CHECK (completion_pct >= 0 AND completion_pct <= 100),
    completed_steps     JSONB NOT NULL DEFAULT '[]'::jsonb,
    best_score_pct      NUMERIC(5,2) CHECK (best_score_pct IS NULL OR (best_score_pct >= 0 AND best_score_pct <= 100)),
    last_attempt_id     UUID REFERENCES assessment_attempts(id) ON DELETE SET NULL,
    started_at          TIMESTAMPTZ,
    completed_at        TIMESTAMPTZ,
    client_updated_at   TIMESTAMPTZ NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (worker_id, module_id)
);

-- 13. certificates (cryptographically signed QR records)
CREATE TABLE certificates (
    id                      UUID PRIMARY KEY,
    certificate_code        VARCHAR(64) NOT NULL UNIQUE,
    organization_id         UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    worker_id               UUID NOT NULL REFERENCES workers(id) ON DELETE RESTRICT,
    module_id               UUID NOT NULL REFERENCES training_modules(id) ON DELETE RESTRICT,
    attempt_id              UUID NOT NULL UNIQUE REFERENCES assessment_attempts(id) ON DELETE RESTRICT,
    signing_device_id       UUID REFERENCES signing_devices(id) ON DELETE SET NULL,
    trusted_key_id          VARCHAR(64) NOT NULL REFERENCES trusted_public_keys(key_id) ON DELETE RESTRICT,
    issuer_identity         VARCHAR(160) NOT NULL,
    worker_name_snapshot    VARCHAR(160) NOT NULL,
    worker_code_snapshot    VARCHAR(64) NOT NULL,
    org_name_snapshot       VARCHAR(180) NOT NULL,
    module_title_snapshot   VARCHAR(180) NOT NULL,
    assessment_score_pct    NUMERIC(5,2) NOT NULL CHECK (assessment_score_pct >= 0 AND assessment_score_pct <= 100),
    locale_issued           VARCHAR(10) NOT NULL DEFAULT 'en'
                            CHECK (locale_issued IN ('en', 'hi', 'sat')),
    issued_at               TIMESTAMPTZ NOT NULL,
    expires_at              TIMESTAMPTZ NOT NULL,
    signature_algorithm     VARCHAR(16) NOT NULL CHECK (signature_algorithm IN ('ES256', 'Ed25519')),
    signed_payload_canonical TEXT NOT NULL,
    signature_b64url        TEXT NOT NULL,
    payload_sha256          CHAR(64) NOT NULL UNIQUE,
    issuance_origin         VARCHAR(16) NOT NULL CHECK (issuance_origin IN ('offline_device', 'online_server')),
    status                  VARCHAR(24) NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active', 'pending_verification', 'expired', 'revoked', 'superseded')),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (expires_at > issued_at)
);

-- 14. revoked_certificates (append-only revocation ledger)
CREATE TABLE revoked_certificates (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    certificate_id      UUID NOT NULL UNIQUE REFERENCES certificates(id) ON DELETE RESTRICT,
    certificate_code    VARCHAR(64) NOT NULL UNIQUE,
    reason_code         VARCHAR(40) NOT NULL
                        CHECK (reason_code IN (
                            'assessment_invalidated',
                            'score_mismatch',
                            'compromised_device_key',
                            'duplicate_issuance',
                            'worker_retraining_required',
                            'administrative_error',
                            'other'
                        )),
    reason_details      TEXT,
    revoked_by          UUID REFERENCES users(id) ON DELETE SET NULL,
    revoked_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. sync_events (server idempotency ledger)
CREATE TABLE sync_events (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    signing_device_id   UUID NOT NULL REFERENCES signing_devices(id) ON DELETE RESTRICT,
    idempotency_key     UUID NOT NULL,
    event_type          VARCHAR(48) NOT NULL
                        CHECK (event_type IN (
                            'worker_upserted',
                            'progress_updated',
                            'attempt_submitted',
                            'certificate_issued'
                        )),
    entity_type         VARCHAR(40) NOT NULL,
    entity_id           UUID NOT NULL,
    payload             JSONB NOT NULL,
    client_created_at   TIMESTAMPTZ NOT NULL,
    processing_status   VARCHAR(24) NOT NULL DEFAULT 'accepted'
                        CHECK (processing_status IN ('accepted', 'duplicate', 'rejected', 'conflict_resolved')),
    error_code          VARCHAR(64),
    error_message       TEXT,
    processed_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (signing_device_id, idempotency_key)
);

-- 16. audit_logs (immutable security & compliance trail)
CREATE TABLE audit_logs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID REFERENCES organizations(id) ON DELETE SET NULL,
    actor_user_id       UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_device_id     UUID REFERENCES signing_devices(id) ON DELETE SET NULL,
    actor_type          VARCHAR(24) NOT NULL
                        CHECK (actor_type IN ('user', 'device', 'system')),
    action              VARCHAR(80) NOT NULL,
    target_type         VARCHAR(48) NOT NULL,
    target_id           VARCHAR(80),
    metadata            JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address          INET,
    user_agent          TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- INDEXES
-- =============================================================================

CREATE INDEX idx_workers_org_status ON workers (organization_id, employment_status);
CREATE INDEX idx_workers_org_name ON workers (organization_id, full_name);
CREATE INDEX idx_training_content_module_locale ON training_content (module_id, locale, translation_status);
CREATE INDEX idx_assessment_questions_assessment ON assessment_questions (assessment_id, competency, is_active);
CREATE INDEX idx_attempts_org_completed ON assessment_attempts (organization_id, completed_at DESC);
CREATE INDEX idx_attempts_worker_module ON assessment_attempts (worker_id, module_id, started_at DESC);
CREATE INDEX idx_progress_org_status ON training_progress (organization_id, status);
CREATE INDEX idx_certificates_org_status_expiry ON certificates (organization_id, status, expires_at);
CREATE INDEX idx_certificates_worker ON certificates (worker_id, issued_at DESC);
CREATE INDEX idx_trusted_keys_scope_status ON trusted_public_keys (key_scope, status);
CREATE INDEX idx_sync_events_org_processed ON sync_events (organization_id, processed_at DESC);
CREATE INDEX idx_audit_logs_org_created ON audit_logs (organization_id, created_at DESC);
CREATE INDEX idx_audit_logs_target ON audit_logs (target_type, target_id);

-- =============================================================================
-- UPDATED_AT TRIGGERS
-- =============================================================================

CREATE TRIGGER trg_organizations_updated_at BEFORE UPDATE ON organizations
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_workers_updated_at BEFORE UPDATE ON workers
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_training_modules_updated_at BEFORE UPDATE ON training_modules
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_training_content_updated_at BEFORE UPDATE ON training_content
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_signing_devices_updated_at BEFORE UPDATE ON signing_devices
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_training_progress_updated_at BEFORE UPDATE ON training_progress
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_certificates_updated_at BEFORE UPDATE ON certificates
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
