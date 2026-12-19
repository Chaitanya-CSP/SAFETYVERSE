# System Architecture & Technical Feasibility

## 1. Purpose

This document defines the Phase 1 technical architecture for **SAFETYVERSE**, including system boundaries, offline-first data flows, AR/3D fallback design, security boundaries, and an honest feasibility audit of the current development host.

---

## 2. Verified Environment & Technical Feasibility Audit

Inspected on `2026-12-19` on Windows:

| Tool / Runtime | Status | Version / Details | Phase Impact |
| --- | --- | --- | --- |
| Node.js | Available | `v24.16.0` | Ready for Phase 2 (React/TS dashboard) & Phase 8 (Node API/sync service) |
| npm / npx | Available | `11.13.0` | Ready |
| Git | Available | `2.53.0.windows.1` | Ready |
| Python | Available | `3.14.4` (`sqlite3 3.50.4`, `PyYAML`) | Ready for schema verification, tooling, and crypto test harnesses |
| Docker CLI | Available | `29.8.0` | Can run local PostgreSQL container for Phase 8 (verify Docker daemon before use) |
| Unity Editor / Hub | **Not installed** | Missing | **Blocker** for compiling/testing Unity scenes, AR Foundation, and `.apk`/`.aab` builds on this host |
| Android SDK / `adb` | **Not installed** | Missing | **Blocker** for Android compilation, emulator testing, and real-device deployment |
| Java / `javac` | **Not installed** | Missing | Required by Unity Android build toolchain (OpenJDK 17) |
| `psql` / `supabase` CLI | **Not installed** | Missing | Use Docker Postgres or Supabase Cloud when Phase 8 begins |
| `dotnet` | Incomplete stub | Runtime/SDK failed to load | Cannot run C# unit tests directly via `dotnet test` yet |

### Realistic Delivery Strategy Given Current Host

- **Directly buildable & testable on this machine:**
  1. Complete system architecture, PostgreSQL & SQLite schemas, OpenAPI contract, and safety/localization specs (Phase 1).
  2. Production-grade Admin Dashboard (`React` + `TypeScript` + `Tailwind CSS` + `Recharts`) + offline QR verification UI (Phase 2 & 7).
  3. Real Node.js/TypeScript backend API with PostgreSQL (via Docker or Supabase), Ed25519 signing/verification service, server-side assessment validation, idempotent sync endpoints, RBAC, and audit logging (Phase 6, 7, 8).
  4. Real standalone C# scripts, Unity project manifests, localization JSON/XML tables, SQLite schema, and Android bridge source code ready to open in Unity 2022.3 LTS / Unity 6 LTS on a workstation with Unity + Android SDK (Phase 3–5).
  5. **Important honesty rule:** Until Unity + Android SDK + physical ARCore Android 10+ devices are available, AR placement, camera permissions, Ol Chiki font shaping on real Android OEM ROMs, and offline device restarts **cannot** be marked as verified on device—they remain explicitly flagged as `REQUIRES REAL DEVICE`.
- **Optional complementary test path:** We can build a clean web-based **interactive verification harness / QR scanner** (for the admin dashboard verifier) and automated Node/Python unit tests for assessment scoring, Ed25519 signing/verification, and offline sync conflict handling so every non-AR business rule is 100% executable and tested right here.

---

## 3. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Device["Android 10+ Worker Device (Offline-First)"]
        UI["Unity Mobile UI (en / hi / sat Ol Chiki)"]
        AR["AR Foundation + ARCore Mode"]
        Fallback["Interactive 3D Fallback Mode"]
        Assess["Practical Assessment Engine"]
        CertLocal["Local Cert Generator & Offline Verifier"]
        Keystore["Android Keystore (Device Ed25519 Key)"]
        SQLite[("Local SQLite DB + Sync Queue")]
        Assets["Bundled Offline 3D/Audio/Font Assets"]
        SyncWorker["Background Sync Worker"]
    end

    subgraph Web["Admin Web Dashboard (React + TS + Tailwind)"]
        AdminUI["Workforce, Training, Analytics & Cert UI"]
        WebVerifier["QR Certificate Verifier"]
    end

    subgraph Cloud["Backend Platform (HTTPS / API v1)"]
        API["REST API Gateway (RBAC + Validation)"]
        Auth["Auth & Session Service (JWT + Refresh)"]
        SyncAPI["Idempotent Sync Service"]
        ScoreVal["Server-Side Assessment Validator"]
        CertAPI["Certification, Key Registry & Revocation"]
        Audit["Audit Logger"]
        PG[("PostgreSQL (Supabase / Self-hosted)")]
        RootHSM["Issuer Root Signing Key (Server-Side / KMS)"]
    end

    UI --> AR
    UI --> Fallback
    UI --> Assess
    UI --> Assets
    Assess --> SQLite
    AR --> SQLite
    Fallback --> SQLite
    Assess --> CertLocal
    CertLocal --> Keystore
    CertLocal --> SQLite
    SQLite --> SyncWorker

    SyncWorker -- "HTTPS when online (batch + idempotency keys)" --> SyncAPI
    AdminUI -- "HTTPS (Bearer JWT)" --> API
    WebVerifier -- "Online revocation check (optional)" --> CertAPI

    API --> Auth
    API --> SyncAPI
    API --> CertAPI
    SyncAPI --> ScoreVal
    SyncAPI --> Audit
    CertAPI --> RootHSM
    CertAPI --> Audit
    Auth --> PG
    SyncAPI --> PG
    ScoreVal --> PG
    CertAPI --> PG
    Audit --> PG
```

---

## 4. Major Subsystems & Design Decisions

### 4.1 Mobile Application (`mobile-app/`)
- **Engine & Stack:** Unity LTS (`2022.3 LTS` or `Unity 6 LTS`), C#, AR Foundation 5.x/6.x, Google ARCore XR Plugin, SQLite (`sqlite-net-pcl` with native Android `libsqlite3`), Android Keystore bridge (Java/Kotlin `.aar` or plugin wrapper).
- **Target:** Android 10 (API 29) and above, ARM64 (`arm64-v8a`) primary ABI, minimum 3 GB RAM recommended.
- **Bundled Offline Assets:** All core 3D industrial props, low-poly hazards, compressed textures (ASTC 6x6 / ETC2 fallback), localized strings (`en`, `hi`, `sat`), bundled fonts (`Inter`, `Noto Sans Devanagari`, `Noto Sans Ol Chiki`), and short voice-over clips ship inside the APK/AAB or local asset bundle so zero network calls are required for training.
- **AR vs. 3D Fallback Decision Flow:**
  ```mermaid
  flowchart LR
      Start["Launch Module"] --> Check["ARSession.CheckAvailability()"]
      Check -->|Supported & Installed| CamPerm{"Camera Permission Granted?"}
      Check -->|Unsupported / Declined| Fallback3D["Interactive 3D Tabletop Mode"]
      CamPerm -->|Yes| ARMode["ARCore Plane Detection & Placement"]
      CamPerm -->|Denied| Explain["Plain-language Explanation + Retry or 3D Mode"]
      Explain -->|Use 3D Mode| Fallback3D
      ARMode -->|Tracking Lost / User Toggle| Fallback3D
  ```
  Both modes bind to the **same** interaction state machine (`IScenarioPresenter`), ensuring identical learning objectives, competency events, and assessment eligibility.

### 4.2 Practical Assessment Engine
- Data-driven JSON/DB question definitions covering three mandatory competencies:
  1. **Hazard Recognition** (image-based hotspot identification, scenario detection)
  2. **PPE Selection** (multi-select appropriate industrial gear; penalizes unsafe/missing critical items)
  3. **Procedure Sequencing** (ordered step drag-and-drop / numbered tap-order for low-literacy accessibility)
- Also supports single-choice MCQ, scenario-based decision trees, and true/false checks.
- Randomization uses a persisted `shuffle_seed` per attempt so interrupted assessments resume in the exact same order without losing progress.
- Every question carries an **explanation key** localized into `en`, `hi`, and `sat`.
- **Server-side integrity:** Offline scores compute locally for immediate feedback and provisional offline certificate issuance. On sync, the client uploads raw structured responses + `shuffle_seed` + `content_version`; the backend **recomputes and validates** the score from authoritative `assessment_questions` before confirming `server_verified = true`.

### 4.3 Cryptographic QR Certification
- Uses **Ed25519** signatures (compact 64-byte signature, fast verification on mid-range phones, strong security margin).
- **Zero embedded master private keys:** Each registered field device generates its own asymmetric keypair inside Android Keystore / hardware-backed storage when possible. An admin provisions/approves the device's **public key** via an enrollment workflow, recording it in `signing_devices` and `trusted_public_keys`.
- Wait—Android Keystore support for Ed25519 varies across Android 10–13 OEM devices! **Technical nuance:** Native Android Keystore added `ECDSA P-256` broadly on Android 6+, whereas `Ed25519` hardware keystore support is only guaranteed on newer API levels / providers.
  - **Architectural choice:** Use **`ECDSA P-256` (SHA-256)** OR **dual-algorithm registry (`alg` field supporting `Ed25519` and `ES256`)** in `trusted_public_keys` and QR headers! For maximum Android 10+ hardware-backed Keystore compatibility, **`ES256` (`ECDSA P-256`)** works natively in Android Keystore on Android 10+ *and* WebCrypto (`SubtleCrypto`) in browsers with zero external polyfills, while **`Ed25519`** remains supported for server root signatures and newer devices. Let's specify `alg` explicitly in every certificate payload (`ES256` default for Android Keystore devices, `Ed25519` supported for server-issued certs/keychains).
- Offline verifiers bundle trusted public keys (root + active provisioned device keys) updated whenever connected.
- Online verifiers additionally query `/api/v1/certificates/{certificateCode}/verify` to check live revocation status and server score validation status.

### 4.4 Offline Synchronization Architecture
- Append-only **`sync_events`** outbox table in SQLite.
- Every state change (worker profile upsert, training progress checkpoint, assessment attempt submission, certificate issuance) writes to domain table **and** outbox table inside a single SQLite transaction.
- Every event has a client-generated UUIDv4 **`idempotency_key`**.
- Sync sends bounded batches (max 100 events) over HTTPS with exponential backoff + jitter.
- Server enforces `UNIQUE (device_id, idempotency_key)` so retries never duplicate records.
- Conflict rules:
  - Worker demographics: field-level timestamp LWW (`updated_at`), admin overrides locked fields.
  - Training progress: monotonic merge (highest stage/completed union; never regresses completed module to incomplete).
  - Assessment attempts: immutable append-only records keyed by `attempt_id`.
  - Certificates: immutable issued artifacts; only status transitions (`active` → `revoked` / `superseded`) are authoritative on server.

### 4.5 Admin Web Dashboard (`admin-dashboard/`)
- **Stack:** React 18/19, TypeScript (strict), Tailwind CSS, Recharts, Vite, TanStack Table (or lightweight structured table primitives).
- **Industrial Design System:** Graphite `#171C22` / `#252D35`, warm off-white `#F5F4EF`, white surface `#FFFFFF`, safety orange `#F28C28` reserved for key CTAs & active safety cues, semantic status colors always paired with text labels and crisp geometric icons.
- **No Fake Metrics:** All dashboard KPIs and charts query PostgreSQL via typed API services; empty tables show clear actionable empty states (e.g., "No workers registered yet — Add worker or import CSV").

---

## 5. Non-Functional Requirements & Budgets

| Metric | Target | Enforcement Strategy |
| --- | --- | --- |
| Mid-range Android target | Android 10+ (API 29), 3 GB RAM | ASTC textures, < 15k tris per scene, pooled particles, no heavy post-processing |
| APK base size (offline ready) | < 120 MB (with bundled audio & fonts) | Low-poly industrial assets, Opus/Vorbis mono 24–32 kbps voiceovers, subsetted fonts where safe |
| Offline cold start | < 3.5 s to Home screen | Pre-indexed SQLite, async scene loading |
| Frame rate (AR / 3D mode) | ≥ 30 FPS sustained | Baked lighting / unlit-matcap where needed, capped shadow resolution |
| Certificate QR scan latency | < 1.5 s offline verification | Compact payload (< 550 bytes), ECC Level M |
| Dashboard API p95 latency | < 400 ms (paginated lists) | Indexed foreign keys, server-side pagination, query limits |
| Accessibility | WCAG AA contrast (≥ 4.5:1 text), ≥ 48 dp touch targets | Shared design tokens & component tests |
