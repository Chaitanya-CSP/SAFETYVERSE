-- =============================================================================
-- SAFETYVERSE — PostgreSQL Migration 0002: Reference Data Seed
-- Contains ONLY structural reference records (roles & mandatory modules).
-- Intentionally contains ZERO fake organizations, workers, attempts, or stats.
-- =============================================================================

INSERT INTO admin_roles (code, display_name, description, permissions) VALUES
(
    'super_admin',
    'Super Administrator',
    'Platform-wide administration including organization provisioning, signing keys, and security logs.',
    '["org:manage","users:manage","workers:manage","training:manage","certificates:read","certificates:verify","certificates:revoke","devices:manage","keys:manage","analytics:read","audit:read"]'::jsonb
),
(
    'org_admin',
    'Organization Administrator',
    'Manages workers, training progress, certificate verification/revocation, and devices within their organization.',
    '["workers:manage","training:manage","certificates:read","certificates:verify","certificates:revoke","devices:manage","analytics:read","audit:read"]'::jsonb
),
(
    'safety_officer',
    'Safety Officer / Trainer',
    'Reviews worker compliance, training completion, weak competencies, and verifies certificates.',
    '["workers:read","workers:write","training:read","certificates:read","certificates:verify","analytics:read"]'::jsonb
),
(
    'auditor',
    'Compliance Auditor',
    'Read-only access to training history, certificate validity, revocation status, and audit logs.',
    '["workers:read","training:read","certificates:read","certificates:verify","analytics:read","audit:read"]'::jsonb
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO training_modules (
    code,
    module_number,
    slug,
    default_title,
    difficulty,
    estimated_minutes,
    is_mandatory,
    active_version,
    passing_score_pct,
    cert_validity_days,
    status
) VALUES
(
    'FIRE_SAFETY_01',
    1,
    'fire-safety-evacuation',
    'Fire Safety & Emergency Evacuation',
    'standard',
    25,
    TRUE,
    1,
    80.00,
    365,
    'under_review'
),
(
    'GAS_CONFINED_02',
    2,
    'gas-leak-confined-space',
    'Gas Leak & Confined Space Safety',
    'advanced',
    30,
    TRUE,
    1,
    80.00,
    365,
    'under_review'
)
ON CONFLICT (code) DO NOTHING;
