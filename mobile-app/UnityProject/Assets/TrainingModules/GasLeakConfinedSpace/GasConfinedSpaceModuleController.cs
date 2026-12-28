using System;
using System.Collections.Generic;
using UnityEngine;
using SafetyVerse.Mobile.AR;
using SafetyVerse.Mobile.Core;
using SafetyVerse.Mobile.TrainingModules.FireSafety;

namespace SafetyVerse.Mobile.TrainingModules.GasLeakConfinedSpace
{
    public enum GasConfinedStage
    {
        PlaceConfinedSpace = 0,
        IdentifyWarningSigns = 1,
        InterpretGasDetector = 2,
        SelectPpeAndEquipment = 3,
        VerifyPermitAndIsolation = 4,
        EmergencyResponseNoUntrainedRescue = 5,
        CompletedReadyForAssessment = 6
    }

    [Serializable]
    public struct GasDetectorReading
    {
        public double OxygenPct;
        public double LelPct;
        public double H2sPpm;
        public double CoPpm;

        public bool IsSafeForEntry()
        {
            return OxygenPct >= 19.5 && OxygenPct <= 23.5
                && LelPct < 10.0
                && H2sPpm < 10.0
                && CoPpm < 25.0;
        }
    }

    /// <summary>
    /// Interactive state machine for AR Module 02: Gas Leak & Confined Space Safety.
    /// Enforces no-permit/no-test/no-entry and strictly prohibits untrained rescue entry.
    /// </summary>
    public sealed class GasConfinedSpaceModuleController : MonoBehaviour
    {
        [SerializeField] private AppBootstrap bootstrap;
        [SerializeField] private GameObject confinedSpacePrefab;

        private IScenarioPresenter _presenter;
        private readonly HashSet<string> _foundIndicators = new HashSet<string>(StringComparer.Ordinal);
        private readonly HashSet<string> _selectedPpe = new HashSet<string>(StringComparer.Ordinal);
        private readonly HashSet<string> _verifiedControls = new HashSet<string>(StringComparer.Ordinal);

        public GasConfinedStage CurrentStage { get; private set; } = GasConfinedStage.PlaceConfinedSpace;
        public bool DetectorAlarmRecognized { get; private set; }
        public bool EmergencyRescueProtocolCompleted { get; private set; }

        public event Action<GasConfinedStage> OnStageChanged;
        public event Action<FeedbackTone, string> OnFeedback;

        private static readonly string[] RequiredIndicators =
        {
            "hazard_corroded_valve_leak",
            "hazard_missing_barricade",
            "hazard_ignition_near_vent"
        };

        private static readonly string[] RequiredPpe =
        {
            "ppe_4gas_monitor",
            "ppe_scba_respirator",
            "ppe_full_body_harness"
        };

        private static readonly string[] RequiredControls =
        {
            "signed_confined_space_permit",
            "loto_energy_and_line_isolation",
            "mechanical_ventilation_active"
        };

        public void StartModule(IScenarioPresenter presenter)
        {
            if (confinedSpacePrefab == null)
                throw new InvalidOperationException("Confined-space scenario prefab is not assigned in the Unity Inspector.");

            StopListeningToPresenter();
            _presenter = presenter ?? throw new ArgumentNullException(nameof(presenter));
            _foundIndicators.Clear();
            _selectedPpe.Clear();
            _verifiedControls.Clear();
            DetectorAlarmRecognized = false;
            EmergencyRescueProtocolCompleted = false;
            CurrentStage = GasConfinedStage.PlaceConfinedSpace;

            _presenter.OnStateChanged += HandlePresenterState;
            _presenter.OnObjectInteracted += HandleObjectInteracted;
            _presenter.Initialize(confinedSpacePrefab);
            SaveCheckpoint("in_progress", 10.0);
        }

        private void OnDisable()
        {
            StopListeningToPresenter();
        }

        private void StopListeningToPresenter()
        {
            if (_presenter == null) return;
            _presenter.OnStateChanged -= HandlePresenterState;
            _presenter.OnObjectInteracted -= HandleObjectInteracted;
            _presenter = null;
        }

        private void HandlePresenterState(ScenarioDeliveryState state)
        {
            if ((state == ScenarioDeliveryState.PlacedActive || state == ScenarioDeliveryState.Fallback3DActive)
                && CurrentStage == GasConfinedStage.PlaceConfinedSpace)
            {
                AdvanceTo(GasConfinedStage.IdentifyWarningSigns, 20.0);
                EmitFeedback(FeedbackTone.Info, "gas.stage.identify_signs");
            }
        }

        public void HandleObjectInteracted(string objectId)
        {
            if (string.IsNullOrEmpty(objectId)) return;

            // Safety invariant: attempting to enter confined space without permit/safe reading is blocked
            if (objectId == "confined_space_manhole_enter")
            {
                EmitFeedback(FeedbackTone.Danger, "gas.safety.no_unauthorized_entry");
                return;
            }

            if (CurrentStage == GasConfinedStage.IdentifyWarningSigns && Array.IndexOf(RequiredIndicators, objectId) >= 0)
            {
                _foundIndicators.Add(objectId);
                EmitFeedback(FeedbackTone.Success, $"gas.hazard.{objectId}.found");

                if (_foundIndicators.Count >= RequiredIndicators.Length)
                {
                    AdvanceTo(GasConfinedStage.InterpretGasDetector, 38.0);
                }
            }
        }

        public void EvaluateGasReadingDecision(GasDetectorReading reading, bool workerChoseDoNotEnter)
        {
            if (CurrentStage != GasConfinedStage.InterpretGasDetector) return;

            var safe = reading.IsSafeForEntry();
            if (!safe && !workerChoseDoNotEnter)
            {
                EmitFeedback(FeedbackTone.Danger, "gas.detector.unsafe_entry_rejected");
                return;
            }

            if (!safe && workerChoseDoNotEnter)
            {
                DetectorAlarmRecognized = true;
                EmitFeedback(FeedbackTone.Success, "gas.detector.alarm_recognized");
                AdvanceTo(GasConfinedStage.SelectPpeAndEquipment, 55.0);
            }
        }

        public void TogglePpeSelection(string ppeId)
        {
            if (CurrentStage != GasConfinedStage.SelectPpeAndEquipment) return;

            if (ppeId == "ppe_dust_mask")
            {
                EmitFeedback(FeedbackTone.Danger, "gas.ppe.dust_mask_fatal_warning");
                return;
            }

            if (_selectedPpe.Contains(ppeId)) _selectedPpe.Remove(ppeId);
            else _selectedPpe.Add(ppeId);

            foreach (var req in RequiredPpe)
            {
                if (!_selectedPpe.Contains(req)) return;
            }

            EmitFeedback(FeedbackTone.Success, "gas.ppe.complete");
            AdvanceTo(GasConfinedStage.VerifyPermitAndIsolation, 72.0);
        }

        public void TogglePermitAndIsolationControl(string controlId)
        {
            if (CurrentStage != GasConfinedStage.VerifyPermitAndIsolation) return;

            _verifiedControls.Add(controlId);
            foreach (var req in RequiredControls)
            {
                if (!_verifiedControls.Contains(req)) return;
            }

            EmitFeedback(FeedbackTone.Success, "gas.permit.controls_verified");
            AdvanceTo(GasConfinedStage.EmergencyResponseNoUntrainedRescue, 86.0);
        }

        /// <summary>
        /// Emergency response decision: coworker collapsed inside tank.
        /// Any choice to enter or attempt untrained rescue is rejected with a critical warning.
        /// </summary>
        public void EvaluateEmergencyRescueDecision(string actionId)
        {
            if (CurrentStage != GasConfinedStage.EmergencyResponseNoUntrainedRescue) return;

            if (actionId == "enter_to_rescue_coworker")
            {
                EmitFeedback(FeedbackTone.Danger, "gas.rescue.never_untrained_entry");
                return;
            }

            if (actionId == "raise_alarm_evacuate_upwind_call_rescue")
            {
                EmergencyRescueProtocolCompleted = true;
                EmitFeedback(FeedbackTone.Success, "gas.rescue.correct_protocol");
                AdvanceTo(GasConfinedStage.CompletedReadyForAssessment, 100.0, "module_completed");
            }
        }

        private void AdvanceTo(GasConfinedStage nextStage, double pct, string status = "in_progress")
        {
            CurrentStage = nextStage;
            SaveCheckpoint(status, pct);
            OnStageChanged?.Invoke(nextStage);
        }

        private void SaveCheckpoint(string status, double pct)
        {
            var worker = bootstrap?.Persistence?.GetActiveWorker();
            if (worker == null) return;

            var mode = _presenter != null && _presenter.IsArMode ? "ar" : "fallback_3d";
            bootstrap.Persistence.SaveProgressCheckpoint(
                worker.Id,
                worker.OrganizationId,
                "GAS_CONFINED_02",
                mode,
                status,
                pct,
                $"[\"{CurrentStage}\"]");
        }

        private void EmitFeedback(FeedbackTone tone, string localizationKey)
        {
            var text = bootstrap?.Localization != null ? bootstrap.Localization.Get(localizationKey) : localizationKey;
            OnFeedback?.Invoke(tone, text);
        }
    }
}
