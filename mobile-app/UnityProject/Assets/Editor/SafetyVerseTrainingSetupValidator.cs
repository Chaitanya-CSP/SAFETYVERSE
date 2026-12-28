#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using SafetyVerse.Mobile.AR;
using SafetyVerse.Mobile.TrainingModules.FireSafety;
using SafetyVerse.Mobile.TrainingModules.GasLeakConfinedSpace;

namespace SafetyVerse.Mobile.EditorTools
{
    /// <summary>
    /// Read-only project audit for the SafetyVerse AR / 3D training setup.
    /// It never edits scenes, prefabs, build settings, or project assets.
    /// </summary>
    public static class SafetyVerseTrainingSetupValidator
    {
        private static readonly string[] FireInteractables =
        {
            "hazard_overloaded_socket",
            "hazard_flammable_solvent",
            "hazard_blocked_exit",
            "manual_call_point",
            "assembly_point_sign",
            "active_spreading_fire"
        };

        private static readonly string[] GasInteractables =
        {
            "hazard_corroded_valve_leak",
            "hazard_missing_barricade",
            "hazard_ignition_near_vent",
            "confined_space_manhole_enter"
        };

        [MenuItem("SafetyVerse/Validate AR Training Setup")]
        public static void Validate()
        {
            var errors = new List<string>();
            var warnings = new List<string>();
            var loadedRouters = FindInLoadedScenes<ModuleScenarioLaunchRouter>();
            var loadedArPresenters = FindInLoadedScenes<ArPlanePlacementPresenter>();
            var loadedFallbackPresenters = FindInLoadedScenes<Fallback3DPresenter>();
            var loadedFireControllers = FindInLoadedScenes<FireSafetyModuleController>();
            var loadedGasControllers = FindInLoadedScenes<GasConfinedSpaceModuleController>();

            if (loadedRouters.Count == 0) errors.Add("No ModuleScenarioLaunchRouter is present in the currently loaded scene(s).");
            if (loadedArPresenters.Count == 0) errors.Add("No ArPlanePlacementPresenter is present in the currently loaded scene(s).");
            if (loadedFallbackPresenters.Count == 0) errors.Add("No Fallback3DPresenter is present in the currently loaded scene(s).");
            if (loadedFireControllers.Count == 0) errors.Add("No FireSafetyModuleController is present in the currently loaded scene(s).");
            if (loadedGasControllers.Count == 0) errors.Add("No GasConfinedSpaceModuleController is present in the currently loaded scene(s).");

            foreach (var router in loadedRouters)
            {
                CheckObjectReference(router, "arPresenterRoot", errors);
                CheckObjectReference(router, "arPresenter", errors);
                CheckObjectReference(router, "fallbackPresenterRoot", errors);
                CheckObjectReference(router, "fallbackPresenter", errors);
                CheckObjectReference(router, "fireSafetyController", errors);
                CheckObjectReference(router, "gasConfinedSpaceController", errors);
            }

            foreach (var presenter in loadedArPresenters)
            {
                CheckObjectReference(presenter, "arSession", errors);
                CheckObjectReference(presenter, "planeManager", errors);
                CheckObjectReference(presenter, "raycastManager", errors);
                CheckObjectReference(presenter, "placementReticle", errors);
                CheckObjectReference(presenter, "arCamera", errors);
            }

            foreach (var presenter in loadedFallbackPresenters)
                CheckObjectReference(presenter, "fallbackCamera", errors);

            foreach (var controller in loadedFireControllers)
                CheckObjectReference(controller, "fireWorkshopPrefab", errors);
            foreach (var controller in loadedGasControllers)
                CheckObjectReference(controller, "confinedSpacePrefab", errors);

            ValidateScenarioPrefabReferences(loadedFireControllers, "fireWorkshopPrefab", FireInteractables, errors, warnings);
            ValidateScenarioPrefabReferences(loadedGasControllers, "confinedSpacePrefab", GasInteractables, errors, warnings);

            var buildScenes = EditorBuildSettings.scenes.Where(s => s.enabled).ToArray();
            if (buildScenes.Length == 0)
                warnings.Add("No enabled scenes are listed in Build Settings. Add the intended training scene before building an APK.");

            foreach (var scene in buildScenes)
            {
                if (!System.IO.File.Exists(scene.path))
                    errors.Add("Build Settings references a missing scene: " + scene.path);
            }

            var report = "SafetyVerse AR training setup audit\n"
                + "Loaded scenes: " + SceneManager.sceneCount + "\n"
                + "Enabled build scenes: " + buildScenes.Length + "\n\n"
                + "ERRORS (" + errors.Count + ")\n- " + (errors.Count == 0 ? "None" : string.Join("\n- ", errors))
                + "\n\nWARNINGS (" + warnings.Count + ")\n- " + (warnings.Count == 0 ? "None" : string.Join("\n- ", warnings))
                + "\n\nThis is a static Editor-side reference check. It does not compile scripts, validate ARCore device support, or prove runtime behaviour.";

            Debug.Log(report);
            EditorUtility.DisplayDialog("SafetyVerse Setup Audit",
                errors.Count == 0
                    ? "No missing required references were detected in the loaded scene(s). Review the Console for warnings and remaining runtime checks."
                    : errors.Count + " setup issue(s) found. Review the Console for the exact objects and fields.",
                "OK");
        }

        private static List<T> FindInLoadedScenes<T>() where T : Component
        {
            var found = new List<T>();
            for (var i = 0; i < SceneManager.sceneCount; i++)
            {
                var scene = SceneManager.GetSceneAt(i);
                if (!scene.isLoaded) continue;
                foreach (var root in scene.GetRootGameObjects())
                    found.AddRange(root.GetComponentsInChildren<T>(true));
            }
            return found;
        }

        private static void CheckObjectReference(UnityEngine.Object target, string propertyName, List<string> errors)
        {
            var serialized = new SerializedObject(target);
            var property = serialized.FindProperty(propertyName);
            if (property == null)
            {
                errors.Add(target.name + " (" + target.GetType().Name + ") has no serialized field '" + propertyName + "'.");
                return;
            }
            if (property.propertyType != SerializedPropertyType.ObjectReference || property.objectReferenceValue == null)
                errors.Add(target.name + " (" + target.GetType().Name + ") is missing Inspector reference '" + propertyName + "'.");
        }

        private static void ValidateScenarioPrefabReferences<T>(
            List<T> controllers,
            string prefabField,
            string[] requiredIds,
            List<string> errors,
            List<string> warnings) where T : Component
        {
            foreach (var controller in controllers)
            {
                var property = new SerializedObject(controller).FindProperty(prefabField);
                if (property == null || property.objectReferenceValue == null) continue;

                var prefab = property.objectReferenceValue as GameObject;
                if (prefab == null)
                {
                    errors.Add(controller.name + ": '" + prefabField + "' is not a GameObject prefab.");
                    continue;
                }

                var ids = new HashSet<string>(StringComparer.Ordinal);
                foreach (var item in prefab.GetComponentsInChildren<ScenarioInteractable>(true))
                    if (!string.IsNullOrWhiteSpace(item.InteractableId)) ids.Add(item.InteractableId);

                var missing = requiredIds.Where(id => !ids.Contains(id)).ToArray();
                if (missing.Length > 0)
                    warnings.Add(prefab.name + " is missing expected ScenarioInteractable IDs: " + string.Join(", ", missing));
            }
        }
    }
}
#endif
