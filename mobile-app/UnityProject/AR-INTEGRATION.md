# SafetyVerse AR delivery integration

## Current implementation status

The repository contains the AR Foundation/ARCore plane-placement presenter, an interactive 3D fallback presenter, the persisted delivery-mode selector, and the two required training-module controllers. The Android camera permission flow now waits for Unity's permission callbacks (with a timeout and OS-state recheck) instead of assuming a fixed 0.4-second delay.

**Scene integration is not complete in this repository snapshot.** There are currently no Unity `.unity` scene or `.prefab` files in the project tree, so the selector cannot be attached to a real catalogue scene or connected to visible buttons here. No Android APK build or physical-device AR test has been run. Do not describe this as a tested, end-to-end AR app until those steps are completed.

## Required Unity scene wiring

Use Unity 2022.3.48f1 and resolve the packages in `Packages/manifest.json`.

1. Open the module-catalogue scene (create it if the project has no scene yet).
2. Ensure the scene has a persistent object containing `AppBootstrap` and a configured SQLite connection. Wait until `AppBootstrap.Persistence` is initialized before opening the catalogue.
3. Create a `DeliveryModePanel` with:
   - an **AR Training** button,
   - a **3D Training (No Camera)** button,
   - a status `Text` label.
4. Add `AndroidPermissionBridge` to a scene object named `AndroidPermissionBridge`.
5. Add `ModuleDeliveryModeSelector` to `DeliveryModePanel` and assign:
   - **Bootstrap** → the initialized `AppBootstrap` object,
   - **Permission Bridge** → the `AndroidPermissionBridge` object,
   - **AR Button** → the AR Training button,
   - **Fallback 3D Button** → the 3D Training button,
   - **Mode Status Label** → the status label.
6. In each button's On Click event, add the object containing `ModuleDeliveryModeSelector`:
   - AR Training → `ModuleDeliveryModeSelector.SelectArMode()`
   - 3D Training → `ModuleDeliveryModeSelector.SelectFallback3DMode()`
7. Keep the module catalogue launch path reading `preferred_delivery_mode` from the same initialized `AppBootstrap.Persistence`. The existing `ModuleCatalogueController.GetMandatoryModules()` reads that value and `LaunchModule(moduleCode, deliveryMode)` raises the launch event.
8. In the training scene, configure an `ARSession`, `ARPlaneManager`, and `ARRaycastManager` on the AR rig. Assign them, the camera, and the placement reticle to `ArPlanePlacementPresenter`.
9. Configure a tabletop anchor and camera for `Fallback3DPresenter`. Both presenters need actual scenario-root prefabs with colliders and `ScenarioInteractable` components on objects intended to respond to taps.
10. Add `ModuleScenarioLaunchRouter` to a scene object and assign both presenter roots/components plus the Fire Safety and Gas/Confined Space module controllers. Connect `ModuleCatalogueController.OnModuleLaunchRequested` to `ModuleScenarioLaunchRouter.LaunchModule(string moduleCode, string deliveryMode)` in the Inspector. The router activates only the selected presenter and calls the matching module controller's `StartModule` method. The module controllers supply their own serialized scenario prefabs to the presenter.

## Assessment-aligned learning scenarios

- **Fire / evacuation:** provide a safe virtual fire scene, identify the alarm/exit route, choose the correct extinguisher class for the simulated fire, and complete evacuation decisions. Do not use real flames or encourage unsafe physical practice.
- **Gas leak / confined space:** identify the simulated alarm and hazard zone, choose isolation/evacuation actions, and demonstrate that entry requires authorization, atmospheric testing, ventilation, and a rescue plan. Do not instruct trainees to enter a real hazardous area.
- Keep assessment scoring and completion offline. Store the language choice and delivery preference locally. Issue a QR certificate only after the assessment engine confirms the required pass criteria.

## Verification checklist

- [ ] Unity Editor imports the project without C# compile errors.
- [ ] ARCore-supported Android 10+ device: camera explanation appears before the OS permission prompt.
- [ ] Grant camera permission: AR mode becomes selected and a horizontal plane can be detected and tapped.
- [ ] Deny camera permission: 3D fallback remains usable and no camera feed is required.
- [ ] Unsupported device: 3D fallback remains usable.
- [ ] Both mandatory modules launch in the selected mode.
- [ ] Fire and gas/confined-space assessments work offline in English, Hindi, and Santali.
- [ ] QR certificate is generated only after a passing assessment.
- [ ] Test on a mid-range Android device for memory, heat, battery, and sustained frame rate.

## Android build notes

- Enable ARCore support in XR Plug-in Management for Android.
- Keep the camera permission declaration and runtime explanation aligned; request camera permission only when the user explicitly chooses AR.
- Test on a physical ARCore-certified device. An Editor-only run is not evidence of Android AR functionality.
- Preserve the camera-free 3D route as a first-class fallback.
