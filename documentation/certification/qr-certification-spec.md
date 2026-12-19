# Cryptographic QR Certification & Offline Verification Specification

---

## 1. Security Goals

1. **No master private keys on mobile devices:** Private keys never ship inside APK/AAB binaries, Unity scenes, config files, or client JS.
2. **Offline cryptographic verification:** Any authorized verifier (mobile app or admin dashboard) can validate authenticity and integrity offline using a cached bundle of trusted public keys.
3. **Tamper evidence:** Changing a single byte (name, score, module, expiry) invalidates the signature immediately.
4. **Online status authority:** When connected, verifiers also query the backend to confirm server score validation, revocation state, and expiry status.
5. **Android 10+ compatibility:** Supports `ES256` (`ECDSA P-256` with SHA-256 — natively supported in Android Keystore on Android 10+ and browser WebCrypto `SubtleCrypto`) and `Ed25519` (supported for server root issuer keys and newer clients).

---

## 2. Key Hierarchy & Provisioning Model

```mermaid
flowchart TB
    Root["Issuer Root Key (Server KMS / HSM — NEVER on devices)"]
    Device["Field Device Keypair (Generated on-device in Android Keystore)"]
    Reg["Admin Device Provisioning Workflow"]
    Registry[("trusted_public_keys (Public Keys Only)")]
    OfflineBundle["Verifier Public-Key Bundle (Synced to Devices & Dashboard)"]

    Device -- "Exports public key (SPKI) only" --> Reg
    Reg -- "Admin approves & binds to org" --> Registry
    Root -- "Signs server-issued certs / key bundle digest" --> Registry
    Registry --> OfflineBundle
```

- **Device provisioning:**
  1. App generates non-exportable `ES256` keypair in Android Keystore (`StrongBox` when hardware supports it, TEE fallback otherwise).
  2. Device submits its public key (SPKI Base64) + device metadata via `/api/v1/devices/register` (`status = 'pending'`).
  3. An `org_admin` or `super_admin` approves the device in the Admin Dashboard, activating its `key_id` inside `trusted_public_keys`.
  4. Compromised or lost devices are revoked immediately (`status = 'revoked'`), preventing newly synced certs from being trusted and flagging affected offline certs for review.

---

## 3. Canonical QR Payload Format

To stay compact and fast to scan on mid-range Android cameras (**target < 550 bytes**, QR ECC Level `M`), the QR encodes a URL-safe compact envelope:

```text
SV1.<base64url(canonical_payload_json)>.<base64url(signature)>
```

- Prefix `SV1` identifies SAFETYVERSE Certificate Schema v1.
- `canonical_payload_json` uses **sorted keys, compact separators (no extra spaces), UTF-8**:

```json
{
  "alg": "ES256",
  "cid": "SV-2026-000142",
  "exp": "2027-12-19T04:00:00Z",
  "iat": "2026-12-19T04:00:00Z",
  "iss": "sv-issuer-org-01",
  "kid": "dev-k-8f3c91a2",
  "loc": "hi",
  "mod": "FIRE_SAFETY_01",
  "org": "ORG01",
  "ori": "offline_device",
  "scr": 88.5,
  "ver": 1,
  "wid": "W-1042",
  "wnm": "Worker Full Name"
}
```

| Field | Meaning | Required |
| --- | --- | --- |
| `ver` | Payload schema version (`1`) | Yes |
| `alg` | Signature algorithm (`ES256` or `Ed25519`) | Yes |
| `kid` | Key ID referencing `trusted_public_keys.key_id` | Yes |
| `cid` | Unique human-readable Certificate ID | Yes |
| `wid` | Worker ID / Code | Yes |
| `wnm` | Worker name snapshot (printable display) | Yes |
| `org` | Organization code | Yes |
| `iss` | Issuer identity | Yes |
| `mod` | Training module code | Yes |
| `scr` | Assessment score percentage (`0`–`100`) | Yes |
| `loc` | Locale issued (`en`, `hi`, `sat`) | Yes |
| `iat` | Issue timestamp (ISO-8601 UTC) | Yes |
| `exp` | Expiry timestamp (ISO-8601 UTC) | Yes |
| `ori` | `offline_device` or `online_server` | Yes |

*Important:* For `ES256`, `signature` is raw IEEE P1363 `(r || s)` 64 bytes Base64URL-encoded (matching WebCrypto and JWS `ES256` conventions cleanly across C#, Java, and TypeScript).

---

## 4. Verification Decision Tree

```mermaid
flowchart TD
    Scan["Scan QR String"] --> Parse{"Starts with SV1. & 3 parts?"}
    Parse -->|No| Reject["INVALID_FORMAT"]
    Parse -->|Yes| Decode["Decode payload JSON & signature"]
    Decode --> KeyLookup{"kid in trusted_public_keys?"}
    KeyLookup -->|No| UnknownKey["UNTRUSTED_ISSUER_KEY"]
    KeyLookup -->|Revoked| RevKey["ISSUER_KEY_REVOKED"]
    KeyLookup -->|Active| SigCheck{"Cryptographic Signature Valid?"}
    SigCheck -->|No| Tampered["INVALID_SIGNATURE (TAMPERED)"]
    SigCheck -->|Yes| ExpCheck{"Current Time <= exp?"}
    ExpCheck -->|No| Expired["EXPIRED"]
    ExpCheck -->|Yes| RevCache{"cid in local revocation cache?"}
    RevCache -->|Yes| RevokedLocal["REVOKED (cached)"]
    RevCache -->|No| Online{"Network Available?"}
    Online -->|No| ValidOffline["VALID_OFFLINE (note: live revocation unchecked)"]
    Online -->|Yes| ServerCheck{"Server status check"}
    ServerCheck -->|Revoked| RevokedLive["REVOKED"]
    ServerCheck -->|Score Mismatch| Pending["PENDING_VERIFICATION"]
    ServerCheck -->|Active| ValidVerified["VALID_VERIFIED"]
```

---

## 5. Printable & Localized Certificate Rules

- Printable A4 / landscape layout with crisp graphite header, safety orange accent rule, organization identity, certificate code, module title, score, issue/expiry dates, high-contrast QR code (minimum 35 mm × 35 mm quiet zone preserved), and explicit **Scope Disclaimer** noting that the certificate documents completion of a virtual safety training module and does not replace legally mandated physical authorization.
- Supports `en`, `hi` (Noto Sans Devanagari), and `sat` (Noto Sans Ol Chiki) layouts; localized safety terms require reviewer approval before production issuance.
