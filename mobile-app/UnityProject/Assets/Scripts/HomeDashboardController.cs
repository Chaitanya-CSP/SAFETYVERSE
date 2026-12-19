using System;
using UnityEngine;

namespace SafetyVerse.Mobile.Core
{
    [Serializable]
    public sealed class HomeDashboardViewModel
    {
        public string GreetingText;
        public string ConnectivityLabel;
        public string SyncQueueLabel;
        public int AvailableModulesCount;
        public int CompletedModulesCount;
        public int PendingAssessmentsCount;
        public int IssuedCertificatesCount;
        public string CertificateStatusText;
        public string ContinueModuleCode;
    }

    /// <summary>
    /// Builds the worker Home dashboard view model strictly from local SQLite state.
    /// </summary>
    public sealed class HomeDashboardController : MonoBehaviour
    {
        [SerializeField] private AppBootstrap bootstrap;

        public HomeDashboardViewModel BuildViewModel()
        {
            var loc = bootstrap.Localization;
            var db = bootstrap.Persistence;
            var worker = db.GetActiveWorker();

            var workerName = worker != null ? worker.FullName : "Worker";
            var pendingSync = db.GetPendingOutboxCount();
            var certCount = worker != null ? db.GetIssuedCertificateCount(worker.Id) : 0;
            var completedCount = worker != null ? db.GetCompletedModuleCount(worker.Id) : 0;
            var pendingAssessments = worker != null ? db.GetPendingAssessmentCount(worker.Id) : 0;

            return new HomeDashboardViewModel
            {
                GreetingText = loc.Format("home.greeting", workerName),
                ConnectivityLabel = loc.Get(bootstrap.IsOnline ? "status.online" : "status.offline"),
                SyncQueueLabel = pendingSync > 0
                    ? loc.Format("status.sync_pending", pendingSync)
                    : loc.Get("status.sync_clean"),
                AvailableModulesCount = 2,
                CompletedModulesCount = completedCount,
                PendingAssessmentsCount = pendingAssessments,
                IssuedCertificatesCount = certCount,
                CertificateStatusText = certCount > 0
                    ? loc.Format("home.cert_earned", certCount)
                    : loc.Get("home.cert_none"),
                ContinueModuleCode = "FIRE_SAFETY_01",
            };
        }
    }
}
