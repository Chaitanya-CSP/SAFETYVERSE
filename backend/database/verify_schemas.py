"""
SAFETYVERSE Phase 1 Verification Script
Validates:
1. Mobile offline SQLite schema (execution, FK enforcement, CHECK & UNIQUE constraints)
2. PostgreSQL migration DDL structure (16 expected entities, balanced parens, no secrets)
3. Reference seed cleanliness (roles + modules only; no fake workers/orgs/attempts)
4. OpenAPI 3.1 YAML parsing and internal $ref integrity
"""

from pathlib import Path
import re
import sqlite3
import sys
import yaml

ROOT = Path(__file__).resolve().parents[2]
SQLITE_DDL = ROOT / "backend" / "database" / "sqlite_schema.sql"
PG_MIGRATION = ROOT / "backend" / "migrations" / "0001_initial_schema.sql"
PG_SEED = ROOT / "backend" / "migrations" / "0002_seed_reference_data.sql"
OPENAPI = ROOT / "backend" / "api" / "openapi.yaml"

EXPECTED_PG_TABLES = {
    "organizations",
    "admin_roles",
    "users",
    "workers",
    "training_modules",
    "training_content",
    "assessments",
    "assessment_questions",
    "signing_devices",
    "trusted_public_keys",
    "assessment_attempts",
    "training_progress",
    "certificates",
    "revoked_certificates",
    "sync_events",
    "audit_logs",
}

EXPECTED_SQLITE_TABLES = {
    "local_app_state",
    "workers",
    "training_modules",
    "training_content",
    "assessments",
    "assessment_questions",
    "training_progress",
    "assessment_attempts",
    "trusted_public_keys",
    "certificates",
    "revoked_certificates_cache",
    "sync_outbox",
}


def expect_integrity_error(conn: sqlite3.Connection, sql: str, params: tuple, label: str) -> None:
    try:
        conn.execute(sql, params)
    except sqlite3.IntegrityError:
        return
    raise AssertionError(f"Expected IntegrityError for test case: {label}")


def verify_sqlite() -> None:
    ddl = SQLITE_DDL.read_text(encoding="utf-8")
    conn = sqlite3.connect(":memory:")
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.executescript(ddl)

    rows = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ).fetchall()
    tables = {r[0] for r in rows}
    missing = EXPECTED_SQLITE_TABLES - tables
    if missing:
        raise AssertionError(f"Missing SQLite tables: {sorted(missing)}")

    # Positive inserts simulating one complete offline lifecycle
    conn.execute(
        "INSERT INTO workers (id, organization_id, worker_code, full_name, preferred_locale, client_updated_at) "
        "VALUES ('w-1', 'org-1', 'EMP-01', 'Test Worker', 'hi', '2026-12-19T04:00:00Z')"
    )
    conn.execute(
        "INSERT INTO training_modules (id, code, module_number, slug, default_title, difficulty, estimated_minutes, status) "
        "VALUES ('m-1', 'FIRE_SAFETY_01', 1, 'fire-safety-evacuation', 'Fire Safety', 'standard', 25, 'published')"
    )
    conn.execute(
        "INSERT INTO assessments (id, module_id, version) VALUES ('a-1', 'm-1', 1)"
    )
    conn.execute(
        "INSERT INTO assessment_attempts (id, worker_id, organization_id, module_id, assessment_id, attempt_number, shuffle_seed, locale_used, started_at, client_score_pct, passed_client) "
        "VALUES ('att-1', 'w-1', 'org-1', 'm-1', 'a-1', 1, 'seed-abc', 'hi', '2026-12-19T04:00:00Z', 90.0, 1)"
    )
    conn.execute(
        "INSERT INTO trusted_public_keys (id, key_id, key_scope, algorithm, public_key_spki_b64, key_fingerprint, status, valid_from, valid_until) "
        "VALUES ('k-1', 'dev-k-1', 'device_issuer', 'ES256', 'B64PUBKEY', 'abcd1234', 'active', '2026-01-01T00:00:00Z', '2028-01-01T00:00:00Z')"
    )
    conn.execute(
        "INSERT INTO certificates (id, certificate_code, organization_id, worker_id, module_id, attempt_id, trusted_key_id, issuer_identity, worker_name_snapshot, worker_code_snapshot, org_name_snapshot, module_title_snapshot, assessment_score_pct, locale_issued, issued_at, expires_at, signature_algorithm, signed_payload_canonical, signature_b64url, payload_sha256, issuance_origin) "
        "VALUES ('c-1', 'SV-2026-000001', 'org-1', 'w-1', 'm-1', 'att-1', 'dev-k-1', 'sv-issuer', 'Test Worker', 'EMP-01', 'Test Org', 'Fire Safety', 90.0, 'hi', '2026-12-19T04:05:00Z', '2027-12-19T04:05:00Z', 'ES256', '{}', 'sig', 'sha256hex', 'offline_device')"
    )
    conn.execute(
        "INSERT INTO sync_outbox (id, idempotency_key, event_type, entity_type, entity_id, payload_json, created_at, updated_at) "
        "VALUES ('o-1', 'idem-001', 'certificate_issued', 'certificate', 'c-1', '{}', '2026-12-19T04:05:00Z', '2026-12-19T04:05:00Z')"
    )

    # Negative constraint checks
    expect_integrity_error(
        conn,
        "INSERT INTO workers (id, organization_id, worker_code, full_name, preferred_locale, client_updated_at) "
        "VALUES ('w-bad', 'org-1', 'EMP-02', 'Bad Locale', 'xx', '2026-12-19T04:00:00Z')",
        (),
        "invalid worker locale",
    )
    expect_integrity_error(
        conn,
        "INSERT INTO workers (id, organization_id, worker_code, full_name, preferred_locale, client_updated_at) "
        "VALUES ('w-dup', 'org-1', 'EMP-01', 'Dup Code', 'en', '2026-12-19T04:00:00Z')",
        (),
        "duplicate worker_code in same org",
    )
    expect_integrity_error(
        conn,
        "INSERT INTO assessment_attempts (id, worker_id, organization_id, module_id, assessment_id, attempt_number, shuffle_seed, locale_used, started_at, client_score_pct) "
        "VALUES ('att-bad-fk', 'missing-worker', 'org-1', 'm-1', 'a-1', 1, 's', 'en', '2026-12-19T04:00:00Z', 80.0)",
        (),
        "foreign key violation on attempt worker_id",
    )
    expect_integrity_error(
        conn,
        "INSERT INTO assessment_attempts (id, worker_id, organization_id, module_id, assessment_id, attempt_number, shuffle_seed, locale_used, started_at, client_score_pct) "
        "VALUES ('att-bad-score', 'w-1', 'org-1', 'm-1', 'a-1', 2, 's', 'en', '2026-12-19T04:00:00Z', 105.0)",
        (),
        "score percentage > 100",
    )
    expect_integrity_error(
        conn,
        "INSERT INTO sync_outbox (id, idempotency_key, event_type, entity_type, entity_id, payload_json, created_at, updated_at) "
        "VALUES ('o-dup', 'idem-001', 'certificate_issued', 'certificate', 'c-1', '{}', '2026-12-19T04:06:00Z', '2026-12-19T04:06:00Z')",
        (),
        "duplicate idempotency_key in sync_outbox",
    )
    conn.close()
    print(f"[PASS] SQLite schema: {len(tables)} tables verified; positive + 5 negative constraint checks passed.")


def verify_postgres_sql() -> None:
    ddl = PG_MIGRATION.read_text(encoding="utf-8")
    created_tables = set(re.findall(r"CREATE TABLE\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(", ddl))
    missing = EXPECTED_PG_TABLES - created_tables
    if missing:
        raise AssertionError(f"Missing PostgreSQL tables: {sorted(missing)}")

    # Strip line comments before paren balance check
    stripped = "\n".join(line.split("--", 1)[0] for line in ddl.splitlines())
    if stripped.count("(") != stripped.count(")"):
        raise AssertionError(
            f"Unbalanced parentheses in PostgreSQL DDL: (={stripped.count('(')}, )={stripped.count(')')}"
        )

    lower_ddl = ddl.lower()
    if "private_key" in lower_ddl:
        raise AssertionError("Security check failed: private_key column must NOT appear in schema.")

    seed = PG_SEED.read_text(encoding="utf-8")
    for forbidden in ["INSERT INTO workers", "INSERT INTO organizations", "INSERT INTO certificates", "INSERT INTO assessment_attempts"]:
        if forbidden.lower() in seed.lower():
            raise AssertionError(f"Seed cleanliness failed: found '{forbidden}' in reference seed.")

    print(f"[PASS] PostgreSQL DDL: {len(created_tables)} tables verified; balanced syntax; no private_key columns; clean reference seed.")


def verify_openapi() -> None:
    spec = yaml.safe_load(OPENAPI.read_text(encoding="utf-8"))
    assert spec.get("openapi", "").startswith("3.1"), "Expected OpenAPI 3.1.x"
    paths = spec.get("paths", {})
    required_paths = [
        "/health",
        "/auth/login",
        "/dashboard/overview",
        "/workers",
        "/training/modules",
        "/sync/push",
        "/sync/pull",
        "/certificates",
        "/certificates/{certificateCode}/verify",
        "/certificates/{certificateId}/revoke",
        "/devices/register",
        "/keys/trusted",
        "/audit-logs",
    ]
    missing = [p for p in required_paths if p not in paths]
    if missing:
        raise AssertionError(f"Missing OpenAPI paths: {missing}")

    # Verify all local $ref targets resolve
    def walk_refs(node):
        if isinstance(node, dict):
            if "$ref" in node:
                ref = node["$ref"]
                if ref.startswith("#/"):
                    cur = spec
                    for part in ref[2:].split("/"):
                        if part not in cur:
                            raise AssertionError(f"Unresolved OpenAPI $ref: {ref}")
                        cur = cur[part]
            for v in node.values():
                walk_refs(v)
        elif isinstance(node, list):
            for item in node:
                walk_refs(item)

    walk_refs(spec)
    print(f"[PASS] OpenAPI 3.1 spec: {len(paths)} paths parsed; all internal $ref targets resolved.")


if __name__ == "__main__":
    try:
        verify_sqlite()
        verify_postgres_sql()
        verify_openapi()
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        sys.exit(1)
