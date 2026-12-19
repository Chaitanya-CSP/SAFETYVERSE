using System;
using System.Collections.Generic;
using UnityEngine;

namespace SafetyVerse.Mobile.Core
{
    [Serializable]
    public sealed class ModuleCardItem
    {
        public string Code;
        public string Title;
        public string Objectives;
        public int EstimatedMinutes;
        public string DifficultyLabel;
        public string StatusLabel;
        public string PrimaryActionLabel;
        public string DeliveryMode;
    }

    /// <summary>
    /// Provides the two mandatory training modules (FIRE_SAFETY_01 & GAS_CONFINED_02)
    /// with AR or 3D Fallback launch support.
    /// </summary>
    public sealed class ModuleCatalogueController : MonoBehaviour
    {
        [SerializeField] private AppBootstrap bootstrap;

        public event Action<string, string> OnModuleLaunchRequested;

        public List<ModuleCardItem> GetMandatoryModules()
        {
            var loc = bootstrap.Localization;
            var preferredMode = bootstrap.Persistence.GetAppState("preferred_delivery_mode", "fallback_3d");
            var launchLabel = loc.Get(preferredMode == "ar" ? "catalogue.start_ar" : "catalogue.start_3d");

            return new List<ModuleCardItem>
            {
                new ModuleCardItem
                {
                    Code = "FIRE_SAFETY_01",
                    Title = loc.Get("module.fire.title"),
                    Objectives = loc.Get("module.fire.objectives"),
                    EstimatedMinutes = 25,
                    DifficultyLabel = loc.Get("catalogue.difficulty.standard"),
                    StatusLabel = loc.Get("catalogue.status.not_started"),
                    PrimaryActionLabel = launchLabel,
                    DeliveryMode = preferredMode,
                },
                new ModuleCardItem
                {
                    Code = "GAS_CONFINED_02",
                    Title = loc.Get("module.gas.title"),
                    Objectives = loc.Get("module.gas.objectives"),
                    EstimatedMinutes = 30,
                    DifficultyLabel = loc.Get("catalogue.difficulty.advanced"),
                    StatusLabel = loc.Get("catalogue.status.not_started"),
                    PrimaryActionLabel = launchLabel,
                    DeliveryMode = preferredMode,
                },
            };
        }

        public void LaunchModule(string moduleCode, string deliveryMode)
        {
            OnModuleLaunchRequested?.Invoke(moduleCode, deliveryMode);
        }
    }
}
