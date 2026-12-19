# Bundled Fonts Required for Unity TextMeshPro SDF Assets

Place the following font files in this directory before building the Android APK/AAB in Unity:

1. `Inter-Regular.ttf` / `Inter-SemiBold.ttf` / `Inter-Bold.ttf` (English / Latin + tabular numerals)
2. `NotoSansDevanagari-Regular.ttf` / `NotoSansDevanagari-Bold.ttf` (Hindi — Devanagari `U+0900–U+097F`)
3. `NotoSansOlChiki-Regular.ttf` / `NotoSansOlChiki-Bold.ttf` (Santali — Ol Chiki `U+1C50–U+1C7F`)

## Important Android Rendering Notes
- Generate TextMeshPro Font Assets with **Dynamic** or full-range Unicode character sets (`U+0900-097F` for Devanagari, `U+1C50-1C7F` for Ol Chiki).
- **Devanagari shaping:** Standard Unity TextMeshPro may require an OpenType/HarfBuzz shaping helper (or Unity 6 / TMP 3.2+ Arabic/Indic shaping support) for accurate conjuncts and matras. Verify on a physical Android 10+ device before release.
- **Ol Chiki:** Verify every Santali string renders without tofu (`□`) boxes on target mid-range Android devices.
