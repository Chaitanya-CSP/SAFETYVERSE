# Backend Services (`backend/`)

Subdirectories:
- `database/` — Canonical schema reference, mobile offline SQLite DDL (`sqlite_schema.sql`), and verification scripts (`verify_schemas.py`).
- `migrations/` — Ordered PostgreSQL migrations (`0001_initial_schema.sql`, `0002_seed_reference_data.sql`).
- `api/` — OpenAPI 3.1 contract (`openapi.yaml`). Runtime API service planned for **Phase 8**.
- `authentication/` — Auth & RBAC modules (planned Phase 8).
- `synchronization/` — Idempotent offline sync & server-side score validator (planned Phase 8).
- `certification/` — Asymmetric QR signing (`ES256`/`Ed25519`), public-key registry & revocation service (planned Phase 7–8).
