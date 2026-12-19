# Environment Setup & Deployment Guide

---

## 1. Current Workstation Audit (`2026-12-19`)

- **Ready now:** `Node.js v24.16.0`, `npm 11.13.0`, `Git 2.53.0`, `Python 3.14.4` (`sqlite3 3.50.4`, `PyYAML`), `Docker CLI 29.8.0`.
- **Not installed (needed for mobile AR compilation):** Unity Hub + Unity Editor (`2022.3 LTS` or `Unity 6 LTS`), Android Build Support (SDK, NDK, OpenJDK 17), `adb` / Android Platform Tools.
- **Optional for local DB:** PostgreSQL container via Docker (`postgres:16-alpine`) or a Supabase project.

---

## 2. Phase 1 Verification (Runs Immediately)

```powershell
cd C:\Users\asus\.gemini\antigravity\scratch\SAFETYVERSE
python backend/database/verify_schemas.py
```

---

## 3. PostgreSQL Setup (Phase 8 — Docker Example)

Once Docker Desktop is running:

```powershell
docker run --name safetyverse-pg `
  -e POSTGRES_USER=postgres `
  -e POSTGRES_PASSWORD=localdevpassword `
  -e POSTGRES_DB=safetyverse `
  -p 5432:5432 -d postgres:16-alpine

# Apply migrations
Get-Content backend/migrations/0001_initial_schema.sql -Raw | docker exec -i safetyverse-pg psql -U postgres -d safetyverse
Get-Content backend/migrations/0002_seed_reference_data.sql -Raw | docker exec -i safetyverse-pg psql -U postgres -d safetyverse
```

---

## 4. Unity & Android Build Setup (For Mobile AR Testing)

To open and compile `mobile-app/UnityProject` on a supported workstation:

1. Install **Unity Hub** and **Unity 2022.3 LTS** (or Unity 6 LTS) with:
   - Android Build Support
   - Android SDK & NDK Tools
   - OpenJDK 17
2. Add Unity Packages via Package Manager:
   - `AR Foundation` (`5.x` / `6.x`)
   - `Google ARCore XR Plugin`
   - `TextMeshPro`
   - `Input System`
3. Configure Android Player Settings:
   - Minimum API Level: **Android 10.0 (API 29)**
   - Target API Level: latest Google Play supported API
   - Scripting Backend: **IL2CPP**
   - Target Architectures: **ARM64** (`arm64-v8a`)
   - Graphics API: OpenGLES3 (Vulkan optional after device testing)
4. Bundle fonts inside `Assets/Localization/Fonts/`:
   - `Inter` (Latin)
   - `Noto Sans Devanagari` (Devanagari — test ligature shaping on device!)
   - `Noto Sans Ol Chiki` (Santali `U+1C50–U+1C7F`)
5. **Release signing:** Never commit `.keystore`/`.jks` files; inject keystore paths and passwords via CI secrets or local ignored environment variables.
