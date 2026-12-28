# Backend Services (`backend/`)

The backend in this directory contains a Node.js API, authentication and role-based access control, offline synchronization, assessment validation, and QR-certificate verification.

## Implemented source areas

- `api/` — HTTP API server and OpenAPI 3.1 contract.
- `authentication/` — password hashing, JWT signing/verification, and role permissions.
- `database/` — SQLite local repository, PostgreSQL repository, schema definitions, and verification scripts.
- `migrations/` — ordered PostgreSQL schema and reference-data migrations.
- `synchronization/` — idempotent sync processing and server-side assessment score validation.
- `certification/` — ES256/Ed25519 certificate signing and verification.

## Run locally

From the repository root:

```powershell
cd backend
npm install
$env:AUTH_COOKIE_SECRET = "replace-with-a-random-secret-at-least-32-bytes"
npm test
npm start
```

For a local development run, the API can use its development-only fallback secret when `NODE_ENV` is not `production`. Never use that fallback in a deployed environment.

## Production configuration

Set `AUTH_COOKIE_SECRET` to a high-entropy secret of at least 32 bytes. The API now refuses to start in production when this value is missing, shorter than 32 bytes, or equal to the development fallback.

Also configure:

- `DATABASE_URL` — PostgreSQL connection string.
- `CORS_ALLOWED_ORIGINS` — comma-separated, explicit dashboard origins.
- `PORT` — optional service port (defaults to 4000).

Do not commit real environment files, credentials, private signing keys, or production database URLs.

## Important verification boundary

Source code and automated tests are present in the repository. A green test/build result should only be claimed after running the commands in the current environment or through a successful CI workflow. The Unity Android APK and on-device ARCore behaviour still require a configured Unity/Android toolchain and physical-device testing.

## Security limitations requiring follow-up

- `/sync/pull` is currently public and returns the training-module catalogue, active trusted public keys, and certificate revocation metadata. It does not return worker records. Keep this response limited to non-personal verification/synchronization data.
- `/sync/push` currently checks that the submitted device code maps to an active registered device, but it does **not** yet verify a per-request signature proving possession of that device's private key. A device code is an identifier, not an authentication factor. Do not treat this endpoint as production-hardened against device impersonation until signed request authentication, replay protection, and corresponding mobile-client tests are implemented.
- The reusable ES256/Ed25519 request-signature verifier is implemented and unit-tested, and both SQLite and PostgreSQL repository layers now have atomic nonce-claim support. The PostgreSQL nonce table is defined in migration `0003_device_request_nonces.sql`. However, `/sync/push` is **not yet wired to enforce** the verifier, and the Unity client does not yet sign requests. These are security primitives, not end-to-end device authentication.\n- Login and sync endpoints still need production-grade rate limiting and operational monitoring. The API's current source should not be represented as fully hardened merely because JWT secret configuration is enforced.
- The public certificate verification endpoint intentionally exposes certificate status and snapshot fields. Review the fields against the project's privacy policy before using real worker data.

## Device request authentication design

The proposed signed-request protocol, enrollment prerequisites, replay protection, client requirements, and test plan are documented in [`documentation/security/device-request-authentication-design.md`](../documentation/security/device-request-authentication-design.md). The verifier and durable nonce-storage primitives have since been added and tested at the helper/repository level. The API route integration, enrollment activation flow, and Android Keystore client signing remain unimplemented; do not describe signed sync as active.
