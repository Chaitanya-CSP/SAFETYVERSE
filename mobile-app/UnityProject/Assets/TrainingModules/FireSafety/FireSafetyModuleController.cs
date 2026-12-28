using System;
using System.Collections.Generic;
using UnityEngine;
using SafetyVerse.Mobile.AR;
using SafetyVerse.Mobile.Core;

namespace SafetyVerse.Mobile.TrainingModules.FireSafety
{
    public enum FireSafetyStage
    {
        PlaceEnvironment = 0,
        IdentifyHazards = 1,
        SelectPpe = 2,
        ExtinguisherAwareness = 3,
        ActivateAlarmAndEvacuate = 4,
        ReachAssemblyPoint = 5,
        CompletedReadyForAssessment = 6
    }

    public enum FeedbackTone
    {
        Info,
        Success,
        Warning,
        Danger
    }

    /// <summary>
    /// Interactive state machine for AR Module 01: Fire Safety & Emergency Evacuation.
    /// Operates identically under ARCore plane placement or Interactive 3D Fallback.
    /// </summary>
    public sealed class FireSafetyModuleController : MonoBehaviour
    {
        [SerializeField] private AppBootstrap bootstrap;
        [SerializeField] private GameObject fireWorkshopPrefab;

        private IScenarioPresenter _presenter;
        private readonly HashSet<string> _identifiedHazards = new HashSet<string>(StringComparer.Ordinal);
        private readonly HashSet<string> _selectedPpe = new HashSet<string>(StringComparer.Ordinal);

        public FireSafetyStage CurrentStage { get; private set; } = FireSafetyStage.PlaceEnvironment;
        public bool AlarmActivated { get; private set; }
        public bool ReachedAssemblyPoint { get; private set; }
        public bool ControlledExtinguisherDrillCompleted { get; private set; }

        public event Action<FireSafetyStage> OnStageChanged;
        public event Action<FeedbackTone, string> OnFeedback;

        private static readonly string[] RequiredHazards =
        {
            "hazard_overloaded_socket",
            "hazard_flammable_solvent",
            "hazard_blocked_exit"
        };

        private static readonly string[] RequiredPpe =
        {
            "ppe_helmet",
            "ppe_safety_shoes",
            "ppe_high_vis"
        };

        public void StartModule(IScenarioPresenter presenter)
        {
            if (fireWorkshopPrefab == null)
                throw new InvalidOperationException("Fire workshop scenario prefab is not assigned in the Unity Inspector.");

            StopListeningToPresenter();
            _presenter = presenter ?? throw new ArgumentNullException(nameof(presenter));
            _identifiedHazards.Clear();
            _selectedPpe.Clear();
            AlarmActivated = false;
            ReachedAssemblyPoint = false;
            ControlledExtinguisherDrillCompleted = false;
            CurrentStage = FireSafetyStage.PlaceEnvironment;

            _presenter.OnStateChanged += HandlePresenterState;
            _presenter.OnObjectInteracted += HandleObjectInteracted;
            _presenter.Initialize(fireWorkshopPrefab);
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
                && CurrentStage == FireSafetyStage.PlaceEnvironment)
            {
                AdvanceTo(FireSafetyStage.IdentifyHazards, 20.0);
                EmitFeedback(FeedbackTone.Info, "fire.stage.identify_hazards");
            }
        }

        public void HandleObjectInteracted(string objectId)
        {
            if (string.IsNullOrEmpty(objectId)) return;

            // Safety invariant: worker tapping an active/spreading fire directly is warned to evacuate
            if (objectId == "active_spreading_fire")
            {
                EmitFeedback(FeedbackTone.Danger, "fire.safety.never_approach_active");
                return;
            }

            if (CurrentStage == FireSafetyStage.IdentifyHazards && Array.IndexOf(RequiredHazards, objectId) >= 0)
            {
                _identifiedHazards.Add(objectId);
                EmitFeedback(FeedbackTone.Success, $"fire.hazard.{objectId}.found");

                if (_identifiedHazards.Count >= RequiredHazards.Length)
                {
                    AdvanceTo(FireSafetyStage.SelectPpe, 40.0);
                }
                return;
            }

            if (CurrentStage == FireSafetyStage.ActivateAlarmAndEvacuate && objectId == "manual_call_point")
            {
                AlarmActivated = true;
                EmitFeedback(FeedbackTone.Success, "fire.alarm.activated");
                AdvanceTo(FireSafetyStage.ReachAssemblyPoint, 80.0);
                return;
            }

            if (CurrentStage == FireSafetyStage.ReachAssemblyPoint && objectId == "assembly_point_sign")
            {
                if (!AlarmActivated)
                {
                    EmitFeedback(FeedbackTone.Warning, "fire.alarm.required_first");
                    return;
                }

                ReachedAssemblyPoint = true;
                EmitFeedback(FeedbackTone.Success, "fire.assembly.reached");
                AdvanceTo(FireSafetyStage.CompletedReadyForAssessment, 100.0, "module_completed");
            }
        }

        public void TogglePpeSelection(string ppeId)
        {
            if (CurrentStage != FireSafetyStage.SelectPpe) return;

            if (ppeId == "ppe_dust_mask")
            {
                EmitFeedback(FeedbackTone.Warning, "fire.ppe.dust_mask_warning");
                return;
            }

            if (_selectedPpe.Contains(ppeId)) _selectedPpe.Remove(ppeId);
            else _selectedPpe.Add(ppeId);

            var allSelected = true;
            foreach (var req in RequiredPpe)
            {
                if (!_selectedPpe.Contains(req)) { allSelected = false; break; }
            }

            if (allSelected)
            {
                EmitFeedback(FeedbackTone.Success, "fire.ppe.complete");
                AdvanceTo(FireSafetyStage.ExtinguisherAwareness, 55.0);
            }
        }

        /// <summary>
        /// Controlled-scenario extinguisher category check (electrical socket fire).
        /// Rejects water/foam on live electrical equipment.
        /// </summary>
        public void EvaluateExtinguisherChoice(string extinguisherId, bool isControlledSmallFire, bool exitClearBehindUser)
        {
            if (CurrentStage != FireSafetyStage.ExtinguisherAwareness) return;

            if (!isControlledSmallFire || !exitClearBehindUser)
            {
                EmitFeedback(FeedbackTone.Danger, "fire.safety.evacuate_instead_of_fighting");
                AdvanceTo(FireSafetyStage.ActivateAlarmAndEvacuate, 70.0);
                return;
            }

            if (extinguisherId == "ext_water" || extinguisherId == "ext_foam")
            {
                EmitFeedback(FeedbackTone.Danger, "fire.extinguisher.electrical_shock_warning");
                return;
            }

            if (extinguisherId == "ext_co2" || extinguisherId == "ext_abc_dcp")
            {
                ControlledExtinguisherDrillCompleted = true;
                EmitFeedback(FeedbackTone.Success, "fire.extinguisher.correct_controlled");
                AdvanceTo(FireSafetyStage.ActivateAlarmAndEvacuate, 70.0);
            }
        }

        private void AdvanceTo(FireSafetyStage nextStage, double pct, string status = "in_progress")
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
                "FIRE_SAFETY_01",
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
