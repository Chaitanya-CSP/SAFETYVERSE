using UnityEngine;
using SafetyVerse.Mobile.TrainingModules.FireSafety;
using SafetyVerse.Mobile.TrainingModules.GasLeakConfinedSpace;

namespace SafetyVerse.Mobile.AR
{
    /// <summary>
    /// Routes the catalogue's module launch event to the matching training controller
    /// and the selected AR or camera-free 3D presenter.
    /// Assign all references in the Unity Inspector; no scene assets are generated here.
    /// </summary>
    public sealed class ModuleScenarioLaunchRouter : MonoBehaviour
    {
        [Header("Presenter roots")]
        [SerializeField] private GameObject arPresenterRoot;
        [SerializeField] private ArPlanePlacementPresenter arPresenter;
        [SerializeField] private GameObject fallbackPresenterRoot;
        [SerializeField] private Fallback3DPresenter fallbackPresenter;

        [Header("Module controllers")]
        [SerializeField] private FireSafetyModuleController fireSafetyController;
        [SerializeField] private GasConfinedSpaceModuleController gasConfinedSpaceController;

        public void LaunchModule(string moduleCode, string deliveryMode)
        {
            var useAr = string.Equals(deliveryMode, "ar", System.StringComparison.OrdinalIgnoreCase);
            var presenter = SelectPresenter(useAr);
            if (presenter == null)
            {
                Debug.LogError("SafetyVerse: No configured scenario presenter is available.");
                return;
            }

            switch (moduleCode)
            {
                case "FIRE_SAFETY_01":
                    if (fireSafetyController == null)
                    {
                        Debug.LogError("SafetyVerse: Fire Safety controller is not assigned.");
                        return;
                    }
                    fireSafetyController.StartModule(presenter);
                    break;

                case "GAS_CONFINED_02":
                    if (gasConfinedSpaceController == null)
                    {
                        Debug.LogError("SafetyVerse: Gas / Confined Space controller is not assigned.");
                        return;
                    }
                    gasConfinedSpaceController.StartModule(presenter);
                    break;

                default:
                    Debug.LogWarning("SafetyVerse: Unknown training module code: " + moduleCode);
                    break;
            }
        }

        private IScenarioPresenter SelectPresenter(bool requestAr)
        {
            if (requestAr && arPresenter != null && arPresenterRoot != null)
            {
                arPresenterRoot.SetActive(true);
                if (fallbackPresenterRoot != null) fallbackPresenterRoot.SetActive(false);
                return arPresenter;
            }

            if (fallbackPresenter != null && fallbackPresenterRoot != null)
            {
                if (arPresenterRoot != null) arPresenterRoot.SetActive(false);
                fallbackPresenterRoot.SetActive(true);
                return fallbackPresenter;
            }

            return null;
        }
    }
}