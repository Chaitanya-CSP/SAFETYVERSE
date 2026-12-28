using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.XR.ARFoundation;
using UnityEngine.XR.ARSubsystems;

namespace SafetyVerse.Mobile.AR
{
    /// <summary>
    /// ARCore horizontal plane detector & single-tap anchor placement controller.
    /// Capped at a single active scenario root to stay within mid-range Android memory/FPS budgets.
    /// </summary>
    public sealed class ArPlanePlacementPresenter : MonoBehaviour, IScenarioPresenter
    {
        [SerializeField] private ARSession arSession;
        [SerializeField] private ARPlaneManager planeManager;
        [SerializeField] private ARRaycastManager raycastManager;
        [SerializeField] private GameObject placementReticle;
        [SerializeField] private Camera arCamera;

        private readonly List<ARRaycastHit> _hits = new List<ARRaycastHit>();
        private GameObject _scenarioPrefab;
        private GameObject _placedInstance;

        public ScenarioDeliveryState State { get; private set; } = ScenarioDeliveryState.Uninitialized;
        public bool IsArMode => State != ScenarioDeliveryState.Fallback3DActive;

        public event Action<ScenarioDeliveryState> OnStateChanged;
        public event Action<string> OnObjectInteracted;

        public void Initialize(GameObject scenarioRootPrefab)
        {
            _scenarioPrefab = scenarioRootPrefab;
            if (arSession != null) arSession.enabled = true;
            if (planeManager != null) planeManager.enabled = true;
            SetState(ScenarioDeliveryState.ScanningSurface);
        }

        private void Update()
        {
            if (State == ScenarioDeliveryState.PlacedActive)
            {
                HandlePlacedObjectTap();
                return;
            }

            if (State != ScenarioDeliveryState.ScanningSurface && State != ScenarioDeliveryState.ReadyToPlace)
                return;

            if (raycastManager == null || arCamera == null) return;

            var screenCenter = new Vector2(Screen.width * 0.5f, Screen.height * 0.5f);
            if (raycastManager.Raycast(screenCenter, _hits, TrackableType.PlaneWithinPolygon))
            {
                var pose = _hits[0].pose;
                if (placementReticle != null)
                {
                    placementReticle.SetActive(true);
                    placementReticle.transform.SetPositionAndRotation(pose.position, pose.rotation);
                }

                if (State != ScenarioDeliveryState.ReadyToPlace)
                {
                    SetState(ScenarioDeliveryState.ReadyToPlace);
                }

                if (Input.touchCount > 0 && Input.GetTouch(0).phase == TouchPhase.Began)
                {
                    PlaceScenarioAt(pose);
                }
            }
            else if (placementReticle != null)
            {
                placementReticle.SetActive(false);
            }
        }

        public void PlaceScenarioAt(Pose pose)
        {
            if (_scenarioPrefab == null || _placedInstance != null) return;

            _placedInstance = Instantiate(_scenarioPrefab, pose.position, pose.rotation);
            if (placementReticle != null) placementReticle.SetActive(false);

            // Disable plane visualization once placed to save GPU fill-rate on mid-range phones
            if (planeManager != null)
            {
                foreach (var plane in planeManager.trackables)
                {
                    plane.gameObject.SetActive(false);
                }
                planeManager.enabled = false;
            }

            SetState(ScenarioDeliveryState.PlacedActive);
        }

        private void HandlePlacedObjectTap()
        {
            if (arCamera == null || Input.touchCount == 0) return;

            var touch = Input.GetTouch(0);
            if (touch.phase != TouchPhase.Began) return;

            var ray = arCamera.ScreenPointToRay(touch.position);
            if (!Physics.Raycast(ray, out var hit, 40f)) return;

            var target = hit.collider.GetComponentInParent<ScenarioInteractable>();
            if (target == null || string.IsNullOrWhiteSpace(target.InteractableId)) return;

            target.TriggerVisualFeedback();
            NotifyObjectTapped(target.InteractableId);
        }

        public void NotifyObjectTapped(string objectId)
        {
            if (string.IsNullOrWhiteSpace(objectId)) return;
            OnObjectInteracted?.Invoke(objectId);
        }

        public void SwitchToFallback3D()
        {
            if (arSession != null) arSession.enabled = false;
            if (planeManager != null) planeManager.enabled = false;
            if (placementReticle != null) placementReticle.SetActive(false);
            SetState(ScenarioDeliveryState.Fallback3DActive);
        }

        public void ResetPlacement()
        {
            if (_placedInstance != null)
            {
                Destroy(_placedInstance);
                _placedInstance = null;
            }
            if (planeManager != null) planeManager.enabled = true;
            SetState(ScenarioDeliveryState.ScanningSurface);
        }

        private void SetState(ScenarioDeliveryState next)
        {
            State = next;
            OnStateChanged?.Invoke(next);
        }
    }
}
