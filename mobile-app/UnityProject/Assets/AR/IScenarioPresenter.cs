using System;
using UnityEngine;

namespace SafetyVerse.Mobile.AR
{
    public enum ScenarioDeliveryState
    {
        Uninitialized,
        ScanningSurface,
        ReadyToPlace,
        PlacedActive,
        Fallback3DActive
    }

    /// <summary>
    /// Unified abstraction between ARCore surface placement and Interactive 3D Fallback
    /// so Module 01 and Module 02 share identical interactions, feedback, and scoring.
    /// </summary>
    public interface IScenarioPresenter
    {
        ScenarioDeliveryState State { get; }
        bool IsArMode { get; }
        event Action<ScenarioDeliveryState> OnStateChanged;
        event Action<string> OnObjectInteracted;

        void Initialize(GameObject scenarioRootPrefab);
        void SwitchToFallback3D();
        void ResetPlacement();
    }
}
