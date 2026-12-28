# API & Synchronization Specification

Machine-readable contract: [`backend/api/openapi.yaml`](../../backend/api/openapi.yaml)

---

## 1. Conventions

- **Base URL:** `/api/v1`
- **Transport:** HTTPS (TLS 1.2+) required in all non-local environments.
- **Format:** JSON UTF-8 (`Content-Type: application/json`), CSV for `/workers/export`.
- **Timestamps:** ISO-8601 UTC (`YYYY-MM-DDTHH:mm:ssZ`).
- **Identifiers:** UUIDv4 for internal PKs and `idempotencyKey`; human-readable unique codes for `workerCode` and `certificateCode`.
- **Error Envelope:**
  ```json
  {
    "error": {
      "code": "CERTIFICATE_ALREADY_REVOKED",
      "message": "This certificate has already been revoked.",
      "details": {},
      "requestId": "req_01J..."
    }
  }
  ```

---

## 2. Offline Synchronization Protocol

### Push Flow (`POST /api/v1/sync/push`)
1. Device reads up to `100` oldest `queued` events from `sync_outbox` (ordered by `created_at`).
2. **Target protocol:** sends batch with `deviceCode` and a device-authentication proof signed by the registered device key. **Current implementation gap:** the present API route only checks that `deviceCode` maps to an active device; it does not yet verify a bearer token or request signature. Do not treat the documented signed-device flow as implemented.
3. Server processes each event inside an isolated DB transaction:
   - Looks up `(signing_device_id, idempotency_key)` in `sync_events`.
   - If already present → returns `duplicate` (safe retry).
   - Validates payload schema against Zod/OpenAPI rules.
   - Applies domain handler:
     - `worker_upserted` → upserts worker by `(organization_id, worker_code)` using `client_updated_at` LWW rule.
     - `progress_updated` → monotonic merge (`not_started` < `in_progress` < `module_completed` < `certified`).
     - `attempt_submitted` → inserts append-only attempt; **recomputes authoritative score** against `assessment_questions`.
     - `certificate_issued` → verifies cryptographic signature using `trusted_public_keys`, checks `attempt_id` uniqueness, confirms `passed_server = true`, detects score mismatches/duplicates.
   - Inserts `sync_events` ledger record + `audit_logs` entry for sensitive actions.
4. Client marks `acknowledged` rows in `sync_outbox` and updates local `sync_status` + `serverValidation` fields.

### Pull Flow (`GET /api/v1/sync/pull?since=<ISO8601>`)
Returns incremental updates since the client's last sync cursor:
- Updated `training_modules`, `training_content` (approved versions only for field distribution), `assessments`, `assessment_questions`.
- Active `trusted_public_keys` (public keys only — updates verifier keyring).
- New `revoked_certificates` entries (updates local offline revocation warning cache).
- Server-side certificate status changes (e.g., `pending_verification` → `active` or `revoked`).

---

## 3. Server-Side Score Re-Validation Rules

| Case | Server Action | Resulting State |
| --- | --- | --- |
| `|client_score_pct - server_score_pct| <= 0.01` and `passed` agrees | Accept & verify | `validation_status = 'verified'`; linked cert `active` |
| Score differs or pass/fail disagrees | Reject client pass claim | `validation_status = 'score_mismatch'`; audit alert; cert held as `pending_verification` or revoked |
| Missing/unknown `question_code` or malformed response | Reject event | `status = 'rejected'`, `errorCode = 'INVALID_ASSESSMENT_RESPONSE'` |
| Certificate submitted without passing attempt | Reject event | `status = 'rejected'`, `errorCode = 'ATTEMPT_NOT_PASSED'` |
| Duplicate `certificate_code` / `payload_sha256` | Idempotent check | Same device replay → `duplicate`; conflicting payload → `rejected` + audit alert |

### 2.1 Client/server event contract — integration status

The following payloads describe the **server-side contract** accepted by the current sync processor. They are not evidence that the Unity client currently emits compatible requests.

| Event type | Required payload fields used by the backend | Unity outbox audit |
| --- | --- | --- |
| `worker_upserted` | `workerCode`, `fullName`; optional `department`, `siteLocation`, `jobRole`, `preferredLocale` | **Incompatible as currently serialized.** The Unity code serializes a `WorkerProfile` object whose C# field names include `WorkerCode`, `FullName`, and `Id`. It does not produce the backend's lower-camel-case payload contract. |
| `progress_updated` | `workerId`, `moduleCode`, `status`, `completionPct`; optional `completedSteps`, `deliveryMode` | **Incompatible as currently queued.** Unity currently emits `moduleId` rather than `moduleCode`; its manually assembled JSON also omits `completedSteps` and `deliveryMode`. |
| `attempt_submitted` | `workerId`, `moduleCode`, `rawResponses`; optional scoring, locale and attempt metadata | No compatible Unity event producer has been verified in the inspected outbox implementation. |
| `certificate_issued` | `workerId`, `attemptId`, `envelope` | **Incompatible as currently queued.** `OfflineCertificationService` writes the canonical certificate JSON string directly as `payload_json`; the backend expects a JSON object with `workerId`, `attemptId`, and `envelope`. The queued event therefore does not match the server contract. |

The backend envelope additionally requires `idempotencyKey` (UUID), `eventType`, `entityType`, `entityId` (UUID), and `clientCreatedAt` for every event. The HTTP batch requires `deviceCode` and an `events` array.

**Required remediation before claiming end-to-end sync:** introduce an explicit Unity DTO per event type with deliberate JSON field names; serialize payloads through those DTOs rather than serializing database models; resolve module IDs to stable module codes before enqueueing progress events; implement and queue assessment events; change certificate queueing to send the required object payload (including the signed envelope and attempt/worker references); and implement acknowledgement/retry handling. Add cross-language contract fixtures and integration tests. Do not silently rename `moduleId` to `moduleCode` unless the value is confirmed to be the backend's canonical module code.

This contract audit does not implement device request-signature verification or replay protection. The active-device-code-only authentication limitation described above remains.
