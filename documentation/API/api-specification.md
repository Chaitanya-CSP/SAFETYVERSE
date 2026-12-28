# API & Synchronization Specification

Machine-readable contract: [`backend/api/openapi.yaml`](../../backend/api/openapi.yaml)

---

## 1. Conventions

- **Base URL:** `/api/v1`
- **Transport:** HTTPS (TLS 1.2+) is required outside local development.
- **Format:** JSON UTF-8 (`Content-Type: application/json`).
- **Timestamps:** ISO-8601 UTC.
- **Identifiers:** UUIDs are used for internal identifiers and event idempotency keys; worker and certificate codes are human-readable identifiers.
- **Error envelope:** API errors use an `error` object with a code, message, optional details, and request ID.

---

## 2. Offline synchronization protocol — implementation status

### Push flow (`POST /api/v1/sync/push`)

The current route accepts a JSON body containing `deviceCode` and between 1 and 100 events. Each event is validated for the envelope fields `idempotencyKey` (UUID), `eventType`, `entityType`, `entityId` (UUID), `clientCreatedAt`, and an object-valued `payload`.

**Device authentication limitation:** the route looks up an active registered device using `deviceCode`. It does not verify a device request signature, bearer token, timestamp, or nonce. Possession of an active device code is therefore not cryptographic proof that the caller controls the device key. Do not describe signed request authentication as implemented.

The current sync processors handle events as follows:

- **Idempotency:** they look up `(signing_device_id, idempotency_key)` in `sync_events` and return `duplicate` when a matching record already exists. This is event-level deduplication, not request-level replay protection. The lookup and subsequent writes are not wrapped in one explicit per-event transaction in the inspected processors; concurrent retries and partial failures therefore need additional hardening and tests before stronger delivery guarantees are claimed.
- **`worker_upserted`:** reads lower-camel-case payload properties such as `workerCode` and `fullName`; the organization is taken from the registered device.
- **`progress_updated`:** reads `workerId`, `moduleCode`, `status`, `completionPct`, and optional `completedSteps` / `deliveryMode`; it merges progress without reducing status or completion percentage.
- **`attempt_submitted`:** recomputes the assessment score on the server using the configured question bank and records a score-mismatch validation status when the client claim differs.
- **`certificate_issued`:** requires a server-passing assessment attempt and verifies the supplied SV1 certificate envelope against trusted public keys before inserting a certificate.

A rejected event is recorded in `sync_events` with an error code and message where the processor can complete that write. A score mismatch also creates an audit-log entry. The current implementation does not establish a general audit-log entry for every sync event.

### Device registration (`POST /api/v1/devices/register`)

The current registration route requires an authenticated administrator with the `devices:manage` permission. It accepts a device code, an algorithm (`ES256` or `Ed25519`), and a base64-encoded public key. The current PostgreSQL and SQLite repository implementations insert the device with status `active` immediately and create an active `device_issuer` trusted-public-key record; the route returns the device ID, generated key ID, and active status. There is no separate pending/approval step in this implementation. The registration code does not prove that the submitted public key was generated or retained by the intended Android device, and `/sync/push` does not yet verify request signatures against this key. Therefore, this route must not be described as a complete secure device-enrolment or device-authentication flow. Before production use, add a secure device-side key-generation and proof-of-possession ceremony, explicit activation policy, and signature verification bound to the registered device and key.

### Pull flow (`GET /api/v1/sync/pull`)

The current endpoint does not implement the documented `since` cursor or incremental synchronization. It returns the current server time, the module catalogue, active trusted public keys, and revocation records in full. It does not currently return the broader training-content, assessment-question, or certificate-status change feed described in the target design.

### Client outbox status

The Unity repository contains a local `sync_outbox` table and enqueue operations. In the inspected source, a complete network sync worker that reads queued events, sends batches, processes per-event acknowledgements, and safely updates retry/acknowledgement state has not been verified. Do not claim end-to-end offline synchronization is complete.

---

## 3. Client/server event contract — integration audit

The following table describes the payload properties read by the backend sync processors and the latest inspected Unity outbox producers. The worker, progress, and certificate producers now use explicit lower-camel-case wire DTOs / payload objects in source. This source-level alignment has not yet been validated by a Unity build or device-to-server integration run.

| Event type | Backend payload properties | Unity outbox audit |
| --- | --- | --- |
| `worker_upserted` | `workerCode`, `fullName`; optional `department`, `siteLocation`, `jobRole`, `preferredLocale` | **Source aligned, runtime unverified.** Unity maps the local profile into a dedicated lower-camel-case `WorkerSyncPayload` instead of serializing the PascalCase database model. |
| `progress_updated` | `workerId`, `moduleCode`, `status`, `completionPct`; optional `completedSteps`, `deliveryMode` | **Source aligned, runtime unverified.** Bundled module IDs are seeded using the stable codes `FIRE_SAFETY_01` and `GAS_CONFINED_02`; the progress DTO sends that value as `moduleCode` and includes `completedSteps` and `deliveryMode`. |
| `attempt_submitted` | `workerId`, `moduleCode`, `rawResponses`; optional `localeUsed`, `clientScorePct`, `passedClient`, `moduleCompleted`, `attemptNumber`, `shuffleSeed`, `startedAt`, `completedAt`, `durationSeconds` | **Source aligned, runtime unverified.** `AssessmentEngine` reads the completed attempt and saved response wrapper from SQLite, maps PascalCase answer fields to lower-camel-case response DTOs, and queues the score claim, attempt metadata, and module-completion state in the event payload. |
| `certificate_issued` | `workerId`, `attemptId`, `envelope` | **Source aligned, runtime unverified.** Unity now queues a structured lower-camel-case payload containing the worker ID, attempt ID, and complete signed SV1 envelope. |

Every event also needs the envelope fields listed in the push flow. The HTTP batch requires `deviceCode` and an `events` array.

### Remaining work before claiming end-to-end sync

1. Implement an outbox sender with acknowledgement handling, bounded retries, and safe state transitions.
2. Add shared JSON contract fixtures and integration tests that exercise actual Unity serialization against both SQLite and PostgreSQL processors.
3. Build and run the Unity app on a supported Android device; verify offline writes, restart recovery, sync acknowledgements, and certificate upload.
4. Harden the server with cryptographically verified device requests, timestamp/nonce replay protection, atomic idempotency handling, and explicit transaction boundaries.

Until these items are implemented and tested together, describe the mobile outbox and backend sync processor as source-aligned components with an unverified end-to-end integration — not as a completed offline sync system.

---

## 4. Server-side assessment validation

The sync processors recompute assessment scores using the server-side question bank. A mismatch between the client score/pass claim and the server result is recorded as `score_mismatch`; the certificate processor only activates a certificate when the linked attempt has a server-verified pass and a verified certificate signature. A passing client-side result alone is not sufficient.
