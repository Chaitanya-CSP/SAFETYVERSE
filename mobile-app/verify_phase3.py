"""
SAFETYVERSE Phase 3 Verification Script
Validates:
1. Localization key parity across en, hi, and sat (zero missing/empty keys)
2. Devanagari (U+0900..U+097F) and Ol Chiki (U+1C50..U+1C7F) script presence
3. translationStatus = pending_review guard on hi and sat
4. File-backed SQLite offline onboarding, progress persistence across DB close/reopen,
   and transactional sync_outbox queuing
"""

import json
from pathlib import Path
import sqlite3
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
LOC_DIR = ROOT / "mobile-app" / "UnityProject" / "Assets" / "Localization"
SQLITE_SCHEMA = ROOT / "backend" / "database" / "sqlite_schema.sql"


def load_catalog(locale: str) -> tuple[dict, dict[str, str]]:
    path = LOC_DIR / locale / "strings.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    entries = {}
    for item in data["entries"]:
        key = item["key"]
        val = item["value"]
        assert key and val, f"Empty key/value in {locale}: {item}"
        assert key not in entries, f"Duplicate key '{key}' in {locale}"
        entries[key] = val
    return data, entries


def verify_localization() -> None:
    en_meta, en = load_catalog("en")
    hi_meta, hi = load_catalog("hi")
    sat_meta, sat = load_catalog("sat")

    assert hi_meta["translationStatus"] == "pending_review", "hi must remain pending_review until signed off"
    assert sat_meta["translationStatus"] == "pending_review", "sat must remain pending_review until signed off"

    en_keys = set(en.keys())
    for locale, mapping in [("hi", hi), ("sat", sat)]:
        keys = set(mapping.keys())
        missing = en_keys - keys
        extra = keys - en_keys
        assert not missing, f"Missing keys in {locale}: {sorted(missing)}"
        assert not extra, f"Extra keys in {locale}: {sorted(extra)}"

    # Verify Devanagari & Ol Chiki codepoints exist
    hi_text = " ".join(hi.values())
    sat_text = " ".join(sat.values())
    assert any("\u0900" <= ch <= "\u097F" for ch in hi_text), "No Devanagari characters found in hi catalog"
    assert any("\u1C50" <= ch <= "\u1C7F" for ch in sat_text), "No Ol Chiki characters found in sat catalog"

    print(f"[PASS] Localization: {len(en)} keys verified with 100% parity across en, hi (Devanagari), and sat (Ol Chiki).")


def verify_offline_persistence_restart() -> None:
    schema = SQLITE_SCHEMA.read_text(encoding="utf-8")
    with tempfile.TemporaryDirectory() as tmp:
        db_path = Path(tmp) / "safetyverse_mobile.db"

        # Session 1: Offline onboarding + module start
        conn1 = sqlite3.connect(db_path)
        conn1.execute("PRAGMA foreign_keys = ON;")
        conn1.executescript(schema)

        with conn1:
            conn1.execute(
                "INSERT INTO training_modules (id, code, module_number, slug, default_title, difficulty, estimated_minutes, status) "
                "VALUES ('m-fire', 'FIRE_SAFETY_01', 1, 'fire-safety-evacuation', 'Fire Safety', 'standard', 25, 'under_review')"
            )
            conn1.execute(
                "INSERT INTO workers (id, organization_id, worker_code, full_name, preferred_locale, client_updated_at, sync_status) "
                "VALUES ('w-101', 'local-offline-org', 'W-101', 'Offline Worker', 'sat', '2026-12-19T04:25:00Z', 'pending')"
            )
            conn1.execute(
                "INSERT INTO local_app_state (key, value, updated_at) VALUES ('onboarding_complete', '1', '2026-12-19T04:25:00Z')"
            )
            conn1.execute(
                "INSERT INTO local_app_state (key, value, updated_at) VALUES ('active_worker_id', 'w-101', '2026-12-19T04:25:00Z')"
            )
            conn1.execute(
                "INSERT INTO training_progress (id, worker_id, organization_id, module_id, delivery_mode, status, completion_pct, completed_steps, started_at, client_updated_at, sync_status) "
                "VALUES ('tp-1', 'w-101', 'local-offline-org', 'm-fire', 'fallback_3d', 'in_progress', 50.0, '[\"hazards\"]', '2026-12-19T04:26:00Z', '2026-12-19T04:26:00Z', 'pending')"
            )
            conn1.execute(
                "INSERT INTO sync_outbox (id, idempotency_key, event_type, entity_type, entity_id, payload_json, status, created_at, updated_at) "
                "VALUES ('o-1', 'idem-w-101', 'worker_upserted', 'worker', 'w-101', '{}', 'queued', '2026-12-19T04:25:00Z', '2026-12-19T04:25:00Z')"
            )
            conn1.execute(
                "INSERT INTO sync_outbox (id, idempotency_key, event_type, entity_type, entity_id, payload_json, status, created_at, updated_at) "
                "VALUES ('o-2', 'idem-tp-1', 'progress_updated', 'training_progress', 'tp-1', '{}', 'queued', '2026-12-19T04:26:00Z', '2026-12-19T04:26:00Z')"
            )
        conn1.close()

        # Session 2: Simulate cold restart
        conn2 = sqlite3.connect(db_path)
        conn2.execute("PRAGMA foreign_keys = ON;")
        onboarded = conn2.execute("SELECT value FROM local_app_state WHERE key='onboarding_complete'").fetchone()
        worker = conn2.execute("SELECT worker_code, preferred_locale FROM workers WHERE id='w-101'").fetchone()
        progress = conn2.execute("SELECT status, completion_pct, delivery_mode FROM training_progress WHERE worker_id='w-101'").fetchone()
        outbox_count = conn2.execute("SELECT COUNT(*) FROM sync_outbox WHERE status='queued'").fetchone()[0]
        conn2.close()

        assert onboarded == ("1",), f"Onboarding state lost: {onboarded}"
        assert worker == ("W-101", "sat"), f"Worker state lost: {worker}"
        assert progress == ("in_progress", 50.0, "fallback_3d"), f"Progress lost: {progress}"
        assert outbox_count == 2, f"Expected 2 queued outbox events, got {outbox_count}"

    print("[PASS] Offline SQLite persistence: onboarding, worker locale, progress, and 2 outbox events survived restart.")


if __name__ == "__main__":
    try:
        verify_localization()
        verify_offline_persistence_restart()
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        sys.exit(1)
