using System;
using System.Collections;
using UnityEngine;
using UnityEngine.UI;
using SafetyVerse.Mobile.AndroidBridge;
using SafetyVerse.Mobile.Core;

namespace SafetyVerse.Mobile.AR
{
    /// <summary>
    /// Connects the module-catalogue AR / 3D choice to the persisted delivery mode.
    /// AR is selected only after ARCore and camera permission have been checked.
    /// Attach the public SelectArMode and SelectFallback3DMode methods to the
    /// corresponding catalogue buttons in the Unity Inspector.
    /// </summary>
    public sealed class ModuleDeliveryModeSelector : MonoBehaviour
    {
        [SerializeField] private AppBootstrap bootstrap;
        [SerializeField] private AndroidPermissionBridge permissionBridge;
        [SerializeField] private Button arButton;
        [SerializeField] private Button fallback3DButton;
        [SerializeField] private Text modeStatusLabel;

        public string SelectedMode { get; private set; } = "fallback_3d";

        public event Action<string> OnDeliveryModeChanged;

        private void Start()
        {
            if (bootstrap == null || bootstrap.Persistence == null)
            {
                SetStatus("Training mode is not ready. Please restart the app.");
                SetButtonsInteractable(false);
                return;
            }

            SelectedMode = NormalizeMode(
                bootstrap.Persistence.GetAppState("preferred_delivery_mode", "fallback_3d"));
            RefreshSelection();
        }

        /// <summary>
        /// Button callback: checks ARCore and requests camera permission if needed.
        /// Unsupported or declined AR automatically selects the offline 3D fallback.
        /// </summary>
        public void SelectArMode()
        {
            if (permissionBridge == null)
            {
                SelectFallback3DMode("AR capability check is unavailable. Using 3D training.");
                return;
            }

            SetButtonsInteractable(false);
            StartCoroutine(permissionBridge.CheckArAndRequestCameraAfterExplanation(
                false,
                capability =>
                {
                    var arAvailable = capability == CameraArCapability.ArSupportedAndPermitted;
                    SaveMode(arAvailable ? "ar" : "fallback_3d");
                    if (!arAvailable)
                    {
                        SetStatus("AR is unavailable or camera access was declined. 3D training is ready.");
                    }
                    RefreshSelection();
                }));
        }

        /// <summary>
        /// Button callback: selects the camera-free interactive 3D experience.
        /// </summary>
        public void SelectFallback3DMode()
        {
            SelectFallback3DMode(null);
        }

        private void SelectFallback3DMode(string message)
        {
            SaveMode("fallback_3d");
            if (!string.IsNullOrEmpty(message)) SetStatus(message);
            RefreshSelection();
        }

        private void SaveMode(string mode)
        {
            SelectedMode = NormalizeMode(mode);
            bootstrap?.Persistence?.SetAppState("preferred_delivery_mode", SelectedMode);
            OnDeliveryModeChanged?.Invoke(SelectedMode);
        }

        private void RefreshSelection()
        {
            SetButtonsInteractable(true);
            if (modeStatusLabel != null)
            {
                modeStatusLabel.text = SelectedMode == "ar"
                    ? "AR training selected — place the scenario on a detected surface."
                    : "3D fallback selected — training works without AR or camera access.";
            }
        }

        private void SetStatus(string message)
        {
            if (modeStatusLabel != null) modeStatusLabel.text = message;
        }

        private void SetButtonsInteractable(bool interactable)
        {
            if (arButton != null) arButton.interactable = interactable;
            if (fallback3DButton != null) fallback3DButton.interactable = interactable;
        }

        private static string NormalizeMode(string mode)
        {
            return string.Equals(mode, "ar", StringComparison.OrdinalIgnoreCase)
                ? "ar"
                : "fallback_3d";
        }
    }
}
