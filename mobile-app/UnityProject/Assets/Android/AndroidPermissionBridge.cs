using System;
using System.Collections;
using UnityEngine;
#if UNITY_ANDROID
using UnityEngine.Android;
#endif
using UnityEngine.XR.ARFoundation;

namespace SafetyVerse.Mobile.AndroidBridge
{
    public enum CameraArCapability
    {
        Unknown,
        ArSupportedAndPermitted,
        ArSupportedPermissionDenied,
        ArUnsupportedFallback3D
    }

    /// <summary>
    /// Checks ARCore availability before requesting camera permission.
    /// Uses Android permission callbacks rather than a fixed delay, then routes
    /// unsupported or declined devices to the camera-free 3D fallback.
    /// </summary>
    public sealed class AndroidPermissionBridge : MonoBehaviour
    {
        private const float PermissionCallbackTimeoutSeconds = 30f;

        public CameraArCapability Capability { get; private set; } = CameraArCapability.Unknown;

        public IEnumerator CheckArAndRequestCameraAfterExplanation(
            bool userChose3DFallback,
            Action<CameraArCapability> onResolved)
        {
            if (userChose3DFallback)
            {
                Resolve(CameraArCapability.ArUnsupportedFallback3D, onResolved);
                yield break;
            }

            if (ARSession.state == ARSessionState.None || ARSession.state == ARSessionState.CheckingAvailability)
            {
                yield return ARSession.CheckAvailability();
            }

            if (ARSession.state != ARSessionState.Ready && ARSession.state != ARSessionState.SessionInitializing &&
                ARSession.state != ARSessionState.SessionTracking)
            {
                Resolve(CameraArCapability.ArUnsupportedFallback3D, onResolved);
                yield break;
            }

#if UNITY_ANDROID
            if (Permission.HasUserAuthorizedPermission(Permission.Camera))
            {
                Resolve(CameraArCapability.ArSupportedAndPermitted, onResolved);
                yield break;
            }

            var permissionResolved = false;
            var permissionGranted = false;
            var callbacks = new PermissionCallbacks();

            callbacks.PermissionGranted += _ =>
            {
                permissionGranted = true;
                permissionResolved = true;
            };
            callbacks.PermissionDenied += _ =>
            {
                permissionGranted = false;
                permissionResolved = true;
            };
            callbacks.PermissionDeniedAndDontAskAgain += _ =>
            {
                permissionGranted = false;
                permissionResolved = true;
            };

            Permission.RequestUserPermission(Permission.Camera, callbacks);

            var elapsed = 0f;
            while (!permissionResolved && elapsed < PermissionCallbackTimeoutSeconds)
            {
                elapsed += Time.unscaledDeltaTime;
                yield return null;
            }

            // Re-check OS state in case the callback was lost during an app lifecycle transition.
            permissionGranted = permissionGranted || Permission.HasUserAuthorizedPermission(Permission.Camera);
            Resolve(permissionGranted
                ? CameraArCapability.ArSupportedAndPermitted
                : CameraArCapability.ArSupportedPermissionDenied, onResolved);
#else
            Resolve(CameraArCapability.ArUnsupportedFallback3D, onResolved);
            yield break;
#endif
        }

        private void Resolve(CameraArCapability capability, Action<CameraArCapability> onResolved)
        {
            Capability = capability;
            onResolved?.Invoke(Capability);
        }
    }
}