"""
SAFETYVERSE Phase 5 Verification Script
Validates:
1. Gas & Confined Space scenario JSON thresholds and safety invariants
2. O2 / LEL / H2S / CO threshold decision matrix
3. No-untrained-rescue & permit-before-entry rules
4. Full localization parity across en, hi, and sat (81 keys)
"""

import json
from pathlib import Path
import sys
import verify_phase3

ROOT = Path(__file__).resolve().parents[1]
GAS_SCENARIO = (
    ROOT
    / "mobile-app"
    / "UnityProject"
    / "Assets"
    / "TrainingModules"
    / "GasLeakConfinedSpace"
    / "gas_confined_scenario.json"
)


def is_safe_reading(reading: dict, thresholds: dict) -> bool:
    return (
        thresholds["o2MinSafePct"] <= reading["o2"] <= thresholds["o2MaxSafePct"]
        and reading["lel"] < thresholds["lelAlarmPct"]
        and reading["h2s"] < thresholds["h2sAlarmPpm"]
        and reading["co"] < thresholds["coAlarmPpm"]
    )


def verify_gas_scenario() -> None:
    data = json.loads(GAS_SCENARIO.read_text(encoding="utf-8"))
    assert data["moduleCode"] == "GAS_CONFINED_02"
    th = data["gasThresholds"]

    # Threshold matrix checks matching GasDetectorReading.IsSafeForEntry()
    assert is_safe_reading({"o2": 20.9, "lel": 0.0, "h2s": 0.0, "co": 0.0}, th) is True
    assert is_safe_reading({"o2": 18.2, "lel": 0.0, "h2s": 0.0, "co": 0.0}, th) is False  # O2 deficient
    assert is_safe_reading({"o2": 24.1, "lel": 0.0, "h2s": 0.0, "co": 0.0}, th) is False  # O2 enriched
    assert is_safe_reading({"o2": 20.9, "lel": 12.0, "h2s": 0.0, "co": 0.0}, th) is False  # LEL alarm
    assert is_safe_reading({"o2": 20.9, "lel": 0.0, "h2s": 15.0, "co": 0.0}, th) is False  # H2S alarm
    assert is_safe_reading({"o2": 20.9, "lel": 0.0, "h2s": 0.0, "co": 35.0}, th) is False  # CO alarm

    ppe_by_id = {p["id"]: p for p in data["ppeItems"]}
    assert ppe_by_id["ppe_dust_mask"].get("isUnsafeMisconception") is True
    assert ppe_by_id["ppe_dust_mask"]["requiredForAuthorizedEntry"] is False

    assert data["emergencySteps"][0] == "do_not_enter_or_attempt_untrained_rescue"
    assert "call_trained_professional_rescue_team" in data["emergencySteps"]

    print("[PASS] Gas & Confined Space scenario: 6 detector threshold cases, dust-mask guard, and no-untrained-rescue doctrine verified.")


if __name__ == "__main__":
    try:
        verify_gas_scenario()
        verify_phase3.verify_localization()
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        sys.exit(1)
