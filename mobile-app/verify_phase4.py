"""
SAFETYVERSE Phase 4 Verification Script
Validates:
1. Fire Safety scenario JSON structure and safety invariants
2. Electrical fire extinguisher safety rules (water/foam disallowed; CO2/ABC allowed)
3. Updated localization parity across en, hi, and sat (re-running Phase 3 check)
"""

import json
from pathlib import Path
import sys
import verify_phase3

ROOT = Path(__file__).resolve().parents[1]
FIRE_SCENARIO = (
    ROOT
    / "mobile-app"
    / "UnityProject"
    / "Assets"
    / "TrainingModules"
    / "FireSafety"
    / "fire_safety_scenario.json"
)


def verify_fire_scenario() -> None:
    data = json.loads(FIRE_SCENARIO.read_text(encoding="utf-8"))
    assert data["moduleCode"] == "FIRE_SAFETY_01"
    assert len(data["hazards"]) >= 3
    assert "evacuation" in data["safetyDoctrine"].lower()

    by_id = {ext["id"]: ext for ext in data["extinguisherClasses"]}
    assert by_id["ext_water"]["safeForElectrical"] is False
    assert by_id["ext_foam"]["safeForElectrical"] is False
    assert by_id["ext_co2"]["safeForElectrical"] is True
    assert by_id["ext_abc_dcp"]["safeForElectrical"] is True

    # Ensure dust mask is explicitly flagged as unsafe misconception
    ppe_by_id = {p["id"]: p for p in data["ppeItems"]}
    assert ppe_by_id["ppe_dust_mask"].get("isUnsafeMisconception") is True
    assert ppe_by_id["ppe_dust_mask"]["requiredForEvacuationReadiness"] is False

    # Ensure alarm & assembly point are in emergency steps
    steps = data["emergencySteps"]
    assert steps[0] == "activate_manual_call_point"
    assert "assemble_at_assembly_point_headcount" in steps

    print("[PASS] Fire Safety scenario: hazards, PPE misconception guard, electrical extinguisher rules, and evacuation steps verified.")


if __name__ == "__main__":
    try:
        verify_fire_scenario()
        verify_phase3.verify_localization()
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        sys.exit(1)
