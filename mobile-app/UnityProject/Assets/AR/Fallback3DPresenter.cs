using System;
using UnityEngine;

namespace SafetyVerse.Mobile.AR
{
    /// <summary>
    /// Interactive 3D tabletop fallback for Android 10+ devices without ARCore
    /// or when camera permission is declined. Supports single-finger orbit and tap-to-inspect.
    /// </summary>
    public sealed class Fallback3DPresenter : MonoBehaviour, IScenarioPresenter
    {
        [SerializeField] private Transform tabletopAnchor;
        [SerializeField] private Camera fallbackCamera;
        [SerializeField] private float orbitSpeed = 0.25f;

        private GameObject _placedInstance;
        private Vector2 _lastTouchPos;
        private bool _dragging;

        public ScenarioDeliveryState State { get; private set; } = ScenarioDeliveryState.Uninitialized;
        public bool IsArMode => false;

        public event Action<ScenarioDeliveryState> OnStateChanged;
        public event Action<string> OnObjectInteracted;

        public void Initialize(GameObject scenarioRootPrefab)
        {
            if (_placedInstance != null) Destroy(_placedInstance);

            var parentPos = tabletopAnchor != null ? tabletopAnchor.position : Vector3.zero;
            var parentRot = tabletopAnchor != null ? tabletopAnchor.rotation : Quaternion.identity;
            _placedInstance = Instantiate(scenarioRootPrefab, parentPos, parentRot);

            State = ScenarioDeliveryState.Fallback3DActive;
            OnStateChanged?.Invoke(State);
        }

        private void Update()
        {
            if (State != ScenarioDeliveryState.Fallback3DActive || _placedInstance == null) return;

            if (Input.touchCount == 1)
            {
                var touch = Input.GetTouch(0);
                if (touch.phase == TouchPhase.Began)
                {
                    _lastTouchPos = touch.position;
                    _dragging = false;
                }
                else if (touch.phase == TouchPhase.Moved)
                {
                    var delta = touch.position - _lastTouchPos;
                    if (delta.sqrMagnitude > 16f) _dragging = true;
                    _placedInstance.transform.Rotate(Vector3.up, -delta.x * orbitSpeed, Space.World);
                    _lastTouchPos = touch.position;
                }
                else if (touch.phase == TouchPhase.Ended && !_dragging)
                {
                    TryRaycastInteractable(touch.position);
                }
            }
        }

        private void TryRaycastInteractable(Vector2 screenPosition)
        {
            if (fallbackCamera == null) return;
            var ray = fallbackCamera.ScreenPointToRay(screenPosition);
            if (Physics.Raycast(ray, out var hit, 40f))
            {
                var target = hit.collider.GetComponentInParent<ScenarioInteractable>();
                if (target != null)
                {
                    target.TriggerVisualFeedback();
                    OnObjectInteracted?.Invoke(target.InteractableId);
                }
            }
        }

        public void SwitchToFallback3D()
        {
            State = ScenarioDeliveryState.Fallback3DActive;
            OnStateChanged?.Invoke(State);
        }

        public void ResetPlacement()
        {
            if (_placedInstance != null)
            {
                _placedInstance.transform.rotation = Quaternion.identity;
            }
        }
    }

    public sealed class ScenarioInteractable : MonoBehaviour
    {
        public string InteractableId;
        [SerializeField] private Renderer highlightRenderer;
        [SerializeField] private Color highlightedTint = new Color(0.95f, 0.55f, 0.16f, 1f); // #F28C28 Safety Orange

        public void TriggerVisualFeedback()
        {
            if (highlightRenderer != null && highlightRenderer.material != null)
            {
                highlightRenderer.material.color = highlightedTint;
            }
        }
    }
}
