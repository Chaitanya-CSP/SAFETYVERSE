# Safety Content & Localization Review Protocol

> **Mandatory Legal & Safety Framing:** SAFETYVERSE is an educational and practical rehearsal aid. It does **not** replace mandatory physical safety training, live fire/evacuation drills, permit-to-work authorization, gas testing with calibrated instruments, competent supervision, or legally mandated certification.

---

## 1. MODULE 01 — Fire Safety & Emergency Evacuation (`FIRE_SAFETY_01`)

- **Estimated duration:** 25 minutes
- **Difficulty:** Standard
- **Passing threshold:** 80% (configurable per module/org)
- **Primary safety doctrine:** **Life safety first.** Evacuation, sounding the alarm, and calling emergency services are always prioritized over firefighting. Workers are never instructed to approach active, spreading, or uncontrolled fires.

### Interactive Scenario Flow (AR & 3D Fallback Parity)
1. **Surface detection / tabletop launch** — place controlled workshop/bay training scene.
2. **Hazard spotting** — identify overloaded socket, improperly stored flammable solvent near heat source, blocked exit route, missing signage.
3. **Warning & alarm activation** — locate manual call point (MCP), activate alarm, notify supervisor / emergency response team.
4. **PPE & readiness recognition** — identify appropriate industrial PPE (safety shoes, helmet, gloves, high-vis; clarify that standard PPE is **not** firefighting turnout gear).
5. **Extinguisher class awareness (controlled scenario only)** — match fuel types to extinguisher classes (Class A solid combustibles, Class B flammable liquids, Class C/flammable gases, Electrical fires — CO2/DCP, never water on electrical or oil fires). Emphasize PASS only for incipient, small, safe-exit-behind-you fires when authorized.
6. **Evacuation route & assembly point** — follow illuminated exit signs, keep low in smoke, avoid lifts, reach designated assembly point, complete headcount check.

### Competency Mapping
- **Hazard Recognition:** Overloaded wiring, flammable storage, blocked exit, smoke warning signs.
- **PPE Selection:** Appropriate evacuation/site readiness gear vs. unsafe assumptions (e.g., dust mask does NOT protect against toxic fire smoke).
- **Procedure Sequencing:** Raise alarm → Stop unsafe work if safe → Evacuate via nearest clear route → Never use lift → Report to assembly point & headcount.

---

## 2. MODULE 02 — Gas Leak & Confined Space Safety (`GAS_CONFINED_02`)

- **Estimated duration:** 30 minutes
- **Difficulty:** Advanced
- **Passing threshold:** 80% (configurable; critical safety questions flagged `is_critical = true`)
- **Primary safety doctrine:** **No permit, no test, no entry.** Never enter an unsafe confined space. Never attempt an untrained rescue—multiple fatalities occur when coworkers rush in to rescue a collapsed worker.

### Interactive Scenario Flow (AR & 3D Fallback Parity)
1. **Confined space setup** — place virtual tank/manhole/pit entrance with hazard barriers and signage.
2. **Hazard indicators** — identify warning signs (hissing sound, odor where applicable — note some deadly gases like CO are odorless, corroded fittings, frost on cylinder, warning labels, dizziness/nausea signs).
3. **Simulated gas detector interpretation** — read calibrated 4-gas detector values against safe baseline training references:
   - Oxygen (`O2`): safe zone typically `19.5% – 23.5%` (deficiency < 19.5%, enrichment > 23.5% = unsafe).
   - Flammable gas (`LEL`): alarm threshold ≥ `10% LEL` (immediate unsafe condition for entry / ignition control).
   - Hydrogen Sulfide (`H2S`) & Carbon Monoxide (`CO`): teach alarm recognition and immediate evacuation/isolation *(exact statutory OELs verified by site safety officer during content review)*.
4. **PPE & equipment recognition** — distinguish atmospheric monitoring/SCBA/rescue tripod/harness systems from ineffective everyday dust masks.
5. **Authorization, isolation & permit-to-work** — lockout/tagout (LOTO) energy/line isolation, mechanical ventilation, continuous atmospheric monitoring, standby attendant role.
6. **Emergency response** — stop work, evacuate upwind, avoid ignition sources, raise alarm, keep area cordoned off, summon **trained professional rescue team**.

### Competency Mapping
- **Hazard Recognition:** Unsafe gas detector readings, odorless hazard awareness, missing barricade/signage, unauthorized entry attempt.
- **PPE Selection:** Respiratory protection distinctions (dust mask vs. supplied air/SCBA), gas monitor, harness/retrieval awareness.
- **Procedure Sequencing:** Stop & clear area → Avoid ignition → Raise alarm / notify supervisor → Enforce LOTO & permit-to-work → Ventilate & test atmosphere → Trained rescue only.

---

## 3. Multilingual Localization & Review Gate (`en`, `hi`, `sat`)

| Language | Code | Bundled Font | Script Check | Approval Gate |
| --- | --- | --- | --- | --- |
| English | `en` | Inter | Latin | Safety Engineer Review |
| Hindi | `hi` | Noto Sans Devanagari | Devanagari shaping (conjuncts/matras) | Qualified Hindi Reviewer + Safety Engineer |
| Santali | `sat` | Noto Sans Ol Chiki | Ol Chiki Unicode block (`U+1C50–U+1C7F`) | Qualified Santali Reviewer + Safety Engineer |

**Mandatory rules:**
1. Every critical safety string, assessment question, option, explanation, and certificate field must exist in `en`, `hi`, and `sat` with zero missing keys before `status` changes to `published`.
2. Any draft or machine-assisted Hindi/Santali translation carries `translation_status = 'pending_review'` and is **blocked** from being labeled final operational guidance.
3. On Android devices, verify **actual glyph shaping** for both Devanagari conjuncts and Ol Chiki characters (Unity TextMeshPro requires SDF font assets baked with the full Unicode ranges + OpenType fallback / HarfBuzz shaping plugin where needed, especially for Devanagari ligatures).
4. Record `safety_reviewer`, `language_reviewer`, and `reviewed_at` inside `training_content`.
