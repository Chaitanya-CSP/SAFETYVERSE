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
    /// Explains camera usage BEFORE triggering Android's runtime permission dialog,
    /// checks ARCore availability, and routes unsupported or declined devices to 3D Fallback.
    /// </summary>
    public sealed class AndroidPermissionBridge : MonoBehaviour
    {
        public CameraArCapability Capability { get; private set; } = CameraArCapability.Unknown;

        public IEnumerator CheckArAndRequestCameraAfterExplanation(
            bool userChose3DFallback,
            Action<CameraArCapability> onResolved)
        {
            if (userChose3DFallback)
            {
                Capability = CameraArCapability.ArUnsupportedFallback3D;
                onResolved?.Invoke(Capability);
                yield break;
            }

            if (ARSession.state == ARSessionState.None || ARSession.state == ARSessionState.CheckingAvailability)
            {
                yield return ARSession.CheckAvailability();
            }

            if (ARSession.state == ARSessionState.Unsupported)
            {
                Capability = CameraArCapability.ArUnsupportedFallback3D;
                onResolved?.Invoke(Capability);
                yield break;
            }

#if UNITY_ANDROID
            if (!Permission.HasUserAuthorizedPermission(Permission.Camera))
            {
                Permission.RequestUserPermission(Permission.Camera);
                yield return new WaitForSecondsRealtime(0.4f);
            }

            Capability = Permission.HasUserAuthorizedPermission(Permission.Camera)
                ? CameraArCapability.ArSupportedAndPermitted
                : CameraArCapability.ArSupportedPermissionDenied;
#else
            Capability = CameraArCapability.ArUnsupportedFallback3D;
#endif

            onResolved?.Invoke(Capability);
        }
    }
}
