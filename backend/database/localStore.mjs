import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

/**
 * Local/test relational store using Node 24's built-in node:sqlite.
 * Mirrors the 16 PostgreSQL entities in backend/migrations/0001_initial_schema.sql
 * so all API, sync, RBAC, and audit logic runs identically without requiring a
 * running Docker Postgres daemon during local dev or CI.
 */
export function createLocalDatabase(dbPath = ':memory:') {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      default_locale TEXT NOT NULL DEFAULT 'en',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      organization_id TEXT REFERENCES organizations(id),
      role_code TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workers (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      worker_code TEXT NOT NULL,
      full_name TEXT NOT NULL,
      department TEXT,
      site_location TEXT,
      job_role TEXT,
      preferred_locale TEXT NOT NULL DEFAULT 'en',
      employment_status TEXT NOT NULL DEFAULT 'active',
      client_updated_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (organization_id, worker_code)
    );

    CREATE TABLE IF NOT EXISTS training_modules (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      module_number INTEGER NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      default_title TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      estimated_minutes INTEGER NOT NULL,
      passing_score_pct REAL NOT NULL DEFAULT 80.0,
      cert_validity_days INTEGER NOT NULL DEFAULT 365,
      status TEXT NOT NULL DEFAULT 'under_review'
    );

    CREATE TABLE IF NOT EXISTS signing_devices (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      device_code TEXT NOT NULL UNIQUE,
      device_label TEXT,
      os_version TEXT,
      arcore_supported INTEGER,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS device_request_nonces (
      signing_device_id TEXT NOT NULL REFERENCES signing_devices(id) ON DELETE CASCADE,
      nonce TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (signing_device_id, nonce)
    );

    CREATE TABLE IF NOT EXISTS trusted_public_keys (
      id TEXT PRIMARY KEY,
      key_id TEXT NOT NULL UNIQUE,
      organization_id TEXT REFERENCES organizations(id),
      signing_device_id TEXT REFERENCES signing_devices(id),
      key_scope TEXT NOT NULL,
      algorithm TEXT NOT NULL,
      public_key_spki_b64 TEXT NOT NULL,
      key_fingerprint TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      valid_from TEXT NOT NULL,
      valid_until TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessment_attempts (
      id TEXT PRIMARY KEY,
      worker_id TEXT NOT NULL REFERENCES workers(id),
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      module_code TEXT NOT NULL,
      signing_device_id TEXT REFERENCES signing_devices(id),
      attempt_number INTEGER NOT NULL,
      shuffle_seed TEXT NOT NULL,
      locale_used TEXT NOT NULL,
      raw_responses TEXT NOT NULL,
      client_score_pct REAL,
      server_score_pct REAL,
      correct_count INTEGER NOT NULL,
      incorrect_count INTEGER NOT NULL,
      competency_breakdown TEXT NOT NULL,
      passed_client INTEGER,
      passed_server INTEGER,
      validation_status TEXT NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      duration_seconds INTEGER,
      synced_at TEXT NOT NULL,
      UNIQUE (worker_id, module_code, attempt_number)
    );

    CREATE TABLE IF NOT EXISTS training_progress (
      id TEXT PRIMARY KEY,
      worker_id TEXT NOT NULL REFERENCES workers(id),
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      module_code TEXT NOT NULL,
      delivery_mode TEXT NOT NULL,
      status TEXT NOT NULL,
      completion_pct REAL NOT NULL,
      completed_steps TEXT NOT NULL,
      best_score_pct REAL,
      client_updated_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (worker_id, module_code)
    );

    CREATE TABLE IF NOT EXISTS certificates (
      id TEXT PRIMARY KEY,
      certificate_code TEXT NOT NULL UNIQUE,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      worker_id TEXT NOT NULL REFERENCES workers(id),
      module_code TEXT NOT NULL,
      attempt_id TEXT NOT NULL UNIQUE REFERENCES assessment_attempts(id),
      signing_device_id TEXT REFERENCES signing_devices(id),
      trusted_key_id TEXT NOT NULL REFERENCES trusted_public_keys(key_id),
      issuer_identity TEXT NOT NULL,
      worker_name_snapshot TEXT NOT NULL,
      worker_code_snapshot TEXT NOT NULL,
      org_name_snapshot TEXT NOT NULL,
      module_title_snapshot TEXT NOT NULL,
      assessment_score_pct REAL NOT NULL,
      locale_issued TEXT NOT NULL,
      issued_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      signature_algorithm TEXT NOT NULL,
      signed_payload_canonical TEXT NOT NULL,
      signature_b64url TEXT NOT NULL,
      payload_sha256 TEXT NOT NULL UNIQUE,
      issuance_origin TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_certificates (
      id TEXT PRIMARY KEY,
      certificate_id TEXT NOT NULL UNIQUE REFERENCES certificates(id),
      certificate_code TEXT NOT NULL UNIQUE,
      reason_code TEXT NOT NULL,
      reason_details TEXT,
      revoked_by TEXT REFERENCES users(id),
      revoked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_events (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL REFERENCES organizations(id),
      signing_device_id TEXT NOT NULL REFERENCES signing_devices(id),
      idempotency_key TEXT NOT NULL,
      event_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      payload TEXT NOT NULL,
      client_created_at TEXT NOT NULL,
      processing_status TEXT NOT NULL,
      error_code TEXT,
      error_message TEXT,
      processed_at TEXT NOT NULL,
      UNIQUE (signing_device_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      organization_id TEXT,
      actor_user_id TEXT,
      actor_device_id TEXT,
      actor_type TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
  `);

  // Seed structural module definitions (matching 0002_seed_reference_data.sql)
  const insertMod = db.prepare(`
    INSERT OR IGNORE INTO training_modules (id, code, module_number, slug, default_title, difficulty, estimated_minutes, passing_score_pct, cert_validity_days, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 80.0, 365, 'under_review')
  `);
  insertMod.run(randomUUID(), 'FIRE_SAFETY_01', 1, 'fire-safety-evacuation', 'Fire Safety & Emergency Evacuation', 'standard', 25);
  insertMod.run(randomUUID(), 'GAS_CONFINED_02', 2, 'gas-leak-confined-space', 'Gas Leak & Confined Space Safety', 'advanced', 30);

  return db;
}

export function writeAuditLog(db, { organizationId = null, actorUserId = null, actorDeviceId = null, actorType, action, targetType, targetId = null, metadata = {} }) {
  db.prepare(`
    INSERT INTO audit_logs (id, organization_id, actor_user_id, actor_device_id, actor_type, action, target_type, target_id, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    randomUUID(),
    organizationId,
    actorUserId,
    actorDeviceId,
    actorType,
    action,
    targetType,
    targetId,
    JSON.stringify(metadata),
    new Date().toISOString(),
  );
}
