# Device request authentication design

## Status

**Partially implemented — not enforced end to end.** A reusable ES256/Ed25519 verifier is implemented and unit-tested in `backend/authentication/deviceRequestAuth.mjs`. SQLite and PostgreSQL repository methods support active device-key lookup and atomic durable nonce claims; PostgreSQL schema is in `backend/migrations/0003_device_request_nonces.sql`. The current `POST /sync/push` route still checks only an active `deviceCode`, and Unity does not yet sign requests. Do not treat device sync as cryptographically authenticated until route integration and client signing are complete.

The certificate envelope signature is a separate mechanism. A valid certificate signature does not authenticate the HTTP request that uploads it.

## Goals

- Prove that each sync request was signed by the private key registered to the active device.
- Bind the signature to the HTTP method, exact request target, timestamp, nonce, and exact body bytes.
- Reject stale requests and nonce reuse.
- Keep private keys on the Android device, preferably in Android Keystore.
- Apply identical verification rules to SQLite-backed tests and PostgreSQL deployments.

## Enrollment prerequisites

1. An administrator authenticates to the dashboard and registers a device code and public key.
2. The Android app generates an ES256 (P-256) or Ed25519 key pair locally. The private key must be non-exportable where the Android Keystore implementation supports it.
3. The app exports only the public key as DER SubjectPublicKeyInfo (SPKI), Base64-encoded, and submits it through the authenticated enrollment process.
4. The backend validates the SPKI encoding and algorithm, binds the key to the device and organization, and records its key ID and validity.
5. Device activation must be an explicit administrative action after the enrollment identity has been checked. The current registration implementation activates devices immediately; that behaviour must be changed as part of the enrollment work.

Do not provision a device by copying a private key from a developer workstation or embedding a shared secret in the APK.

## Request headers

Every protected device request must include:

- `X-SV-Device-Code`: registered device code.
- `X-SV-Key-Id`: active public-key identifier bound to that device.
- `X-SV-Timestamp`: Unix time in seconds, decimal ASCII.
- `X-SV-Nonce`: 16–32 random bytes encoded as unpadded Base64URL.
- `X-SV-Signature`: unpadded Base64URL signature.

The request body must be signed as the exact UTF-8 byte sequence transmitted. An empty body uses the SHA-256 digest of zero bytes.

## Canonical signing input

Construct the following UTF-8 string with literal LF separators and no trailing LF:

```text
SV-DEVICE-REQUEST-V1
<METHOD>
<RAW_PATH_AND_QUERY>
<TIMESTAMP>
<NONCE>
<SHA256_HEX_OF_EXACT_BODY_BYTES>
```

Rules:

- Method is uppercase (for example, `POST`).
- Raw path and query are exactly what the server receives, beginning with `/`; do not include scheme or host. Do not decode, reorder, or normalize query parameters.
- Timestamp and nonce are the exact header strings.
- Body digest is lowercase hexadecimal SHA-256.
- Reject CR/LF in header values and reject ambiguous duplicate authentication headers.
- Do not sign a parsed/re-serialized JSON object; sign the exact transmitted bytes.

## Signature algorithms

- ES256: ECDSA over P-256 with SHA-256. The wire signature is the ASN.1 DER-encoded ECDSA signature, Base64URL without padding.
- Ed25519: Ed25519 signature over the canonical signing input, Base64URL without padding.

The server must select the public key by both key ID and device ID, verify that the key is active and valid at the request timestamp, and ensure the algorithm is the registered algorithm. It must never accept a key merely because the caller supplied a known key ID.

## Server verification order

1. Enforce request size and header limits before reading the body.
2. Require exactly one value for every authentication header.
3. Resolve the active device by device code and the active key by key ID, requiring both to belong to the same organization and device.
4. Parse timestamp strictly and enforce a small documented clock-skew window (initial target: ±300 seconds).
5. Validate nonce encoding and length.
6. Hash the exact raw body bytes and reconstruct the canonical signing input.
7. Verify the signature using the registered SPKI public key and algorithm.
8. Only after successful verification, atomically claim the nonce in durable storage under a unique constraint on (device ID, nonce). Reject an already-used nonce. Store expiry so old nonce records can be safely purged.
9. Only after successful verification and nonce claim, parse and process the request body.

The nonce claim must be atomic across concurrent requests and across all API instances. An in-memory map is not sufficient. The timestamp check limits the useful lifetime of a captured request; the durable nonce constraint prevents replay within that window.

## Persistence and operational requirements

The nonce/replay table is now present in the SQLite local schema and in PostgreSQL migration `0003_device_request_nonces.sql`. Both repositories expose an atomic nonce-claim method. The table contains:

- device ID foreign key;
- nonce value;
- request timestamp;
- creation and expiry timestamps;
- unique constraint on (device ID, nonce).

Use a transaction or atomic insert that returns a conflict when a nonce already exists. The PostgreSQL migration adds an expiry index; both implementations prune expired records during nonce claims. Retain only the minimum data required for replay prevention; do not store request signatures or body contents in the nonce table.

Audit rejected authentication attempts without logging signatures, private data, or full request bodies. Apply rate limits to failed authentication and sync endpoints. Ensure key revocation immediately blocks new requests.

## Client requirements

The Unity client must:

- Generate and retain the private key using Android Keystore through a tested native bridge; do not store it in PlayerPrefs, SQLite, JSON, logs, or ordinary app files.
- Sign the canonical input exactly as specified.
- Persist unsent outbox events until the server acknowledges them.
- Retry with a **new timestamp, nonce, and request signature** for each HTTP attempt while preserving each event's idempotency key.
- Treat authentication failures separately from per-event processing rejections.
- Never retry a request indefinitely after device revocation or key invalidation.

## Required tests before enabling

- Valid ES256 and Ed25519 requests are accepted.
- Wrong method, raw path/query, timestamp, nonce, body byte, signature, device code, or key ID is rejected.
- Key belonging to another device or organization is rejected.
- Expired/future timestamps are rejected.
- Replayed nonce is rejected, including two concurrent requests and requests handled by separate server instances.
- Revoked, expired, and algorithm-mismatched keys are rejected.
- Malformed Base64URL and malformed DER signatures are rejected without a 500 response.
- An invalid request does not reach JSON parsing or sync event processing.
- Unity-generated signatures verify against server fixtures for both algorithms.
- Outbox retries use a fresh request nonce/signature while event idempotency keys remain stable.

## Rollout sequence

1. Implement durable nonce storage and shared backend verification.
2. Add server tests and cross-language golden fixtures.
3. Implement Android Keystore key generation and request signing in Unity.
4. Implement an authenticated enrollment/activation lifecycle.
5. Require signatures on `/sync/push` and protect `/sync/pull` with an appropriate authenticated device flow.
6. Verify on physical Android devices and run concurrency/replay tests.
7. Only then describe device sync as cryptographically authenticated.

Until these steps are complete, `/sync/push` must continue to be described as device-code lookup only, not secure device authentication.
