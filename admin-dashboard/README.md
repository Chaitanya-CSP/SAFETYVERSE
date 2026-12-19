# Admin Web Dashboard (`admin-dashboard/`)

Industrial workforce safety training administration dashboard built with **React 19**, **TypeScript (strict)**, **Tailwind CSS v4**, **Recharts**, and **Vite 6**.

## Status: Phase 2 Complete
- Industrial design system implemented (`#171C22`, `#252D35`, `#F5F4EF`, `#FFFFFF`, `#F28C28`, semantic colors paired with icons and text).
- Accessible native `<dialog>` modals, semantic sortable tables, live `role="status"`/`role="alert"` announcements, skip links, `:focus-visible` outlines, and WCAG-friendly contrast/font-scale settings.
- Live multilingual chrome switcher: English (`en`), Hindi (`hi`, Noto Sans Devanagari), and Santali (`sat`, Noto Sans Ol Chiki) — pending linguistic/safety review badges shown honestly.
- **Zero fake data:** When the Phase 8 backend API is unreachable, KPIs show `—` and tables/charts display clear empty/disconnected states.
- Working offline WebCrypto `SV1.<payload>.<signature>` QR envelope verifier (`src/services/certVerifier.ts`) supporting `ES256` and `Ed25519` SPKI public keys.

## Commands
```powershell
cd C:\Users\asus\.gemini\antigravity\scratch\SAFETYVERSE\admin-dashboard
npm install
npm run dev        # Starts Vite dev server at http://localhost:5173
npm run typecheck  # Strict TypeScript check
npm run build      # TypeScript + Vite production build -> dist/
```
