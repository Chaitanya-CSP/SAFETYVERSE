using System;
using UnityEngine;
using SafetyVerse.Mobile.AndroidBridge;
using SafetyVerse.Mobile.Database;

namespace SafetyVerse.Mobile.Core
{
    public enum OnboardingStep
    {
        Welcome = 0,
        ChooseLanguage = 1,
        CameraExplanation = 2,
        WorkerDetails = 3,
        Completed = 4
    }

    /// <summary>
    /// Implements the 5-step offline-capable onboarding workflow:
    /// Welcome -> Language -> Camera Explanation -> Worker ID/Name -> Home.
    /// Never forces cloud registration for offline training.
    /// </summary>
    public sealed class OnboardingController : MonoBehaviour
    {
        [SerializeField] private AppBootstrap bootstrap;
        [SerializeField] private AndroidPermissionBridge permissionBridge;

        public OnboardingStep CurrentStep { get; private set; } = OnboardingStep.Welcome;
        public string SelectedDeliveryMode { get; private set; } = "ar";

        public event Action<OnboardingStep> OnStepChanged;
        public event Action<string> OnValidationError;
        public event Action OnOnboardingCompleted;

        public void BeginFromSavedState()
        {
            CurrentStep = bootstrap != null && bootstrap.IsOnboardingComplete
                ? OnboardingStep.Completed
                : OnboardingStep.Welcome;
            OnStepChanged?.Invoke(CurrentStep);
        }

        public void AdvanceFromWelcome()
        {
            CurrentStep = OnboardingStep.ChooseLanguage;
            OnStepChanged?.Invoke(CurrentStep);
        }

        public void SelectLanguageAndContinue(string locale)
        {
            bootstrap.SwitchLanguage(locale);
            CurrentStep = OnboardingStep.CameraExplanation;
            OnStepChanged?.Invoke(CurrentStep);
        }

        public void ConfirmCameraStep(bool prefer3DFallback)
        {
            StartCoroutine(permissionBridge.CheckArAndRequestCameraAfterExplanation(
                prefer3DFallback,
                capability =>
                {
                    SelectedDeliveryMode = capability == CameraArCapability.ArSupportedAndPermitted
                        ? "ar"
                        : "fallback_3d";
                    bootstrap.Persistence.SetAppState("preferred_delivery_mode", SelectedDeliveryMode);
                    CurrentStep = OnboardingStep.WorkerDetails;
                    OnStepChanged?.Invoke(CurrentStep);
                }));
        }

        public void SubmitWorkerDetails(string workerCode, string fullName, string siteOrDepartment)
        {
            if (string.IsNullOrWhiteSpace(workerCode) || string.IsNullOrWhiteSpace(fullName))
            {
                OnValidationError?.Invoke(bootstrap.Localization.Get("onboarding.worker.validation_error"));
                return;
            }

            var worker = new WorkerProfile
            {
                WorkerCode = workerCode.Trim(),
                FullName = fullName.Trim(),
                SiteLocation = string.IsNullOrWhiteSpace(siteOrDepartment) ? null : siteOrDepartment.Trim(),
                PreferredLocale = bootstrap.Localization.CurrentLocale,
            };

            bootstrap.Persistence.SaveWorkerOfflineAndQueue(worker);
            bootstrap.Persistence.SetAppState("onboarding_complete", "1");

            CurrentStep = OnboardingStep.Completed;
            OnStepChanged?.Invoke(CurrentStep);
            OnOnboardingCompleted?.Invoke();
        }
    }
}
