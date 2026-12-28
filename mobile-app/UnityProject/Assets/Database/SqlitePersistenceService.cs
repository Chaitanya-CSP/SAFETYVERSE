using System;
using System.Collections.Generic;
using UnityEngine;

namespace SafetyVerse.Mobile.Database
{
    /// <summary>
    /// Offline-first SQLite repository matching backend/database/sqlite_schema.sql.
    /// Guarantees atomic writes to domain tables + sync_outbox and monotonic
    /// progress updates that survive app termination or device restart.
    /// </summary>
    public sealed class SqlitePersistenceService
    {
        private readonly ISqliteConnection _db;

        public SqlitePersistenceService(ISqliteConnection db)
        {
            _db = db ?? throw new ArgumentNullException(nameof(db));
            _db.Execute("PRAGMA foreign_keys = ON;");
        }

        public void InitializeSchema(string schemaSql)
        {
            _db.Execute(schemaSql);
        }

        /// <summary>
        /// Seeds the bundled module identities required by the offline progress foreign key.
        /// The local primary key intentionally uses the stable module code; the server maps
        /// moduleCode to its own UUID when processing sync events.
        /// </summary>
        public void EnsureBundledModules()
        {
            _db.RunInTransaction(() =>
            {
                _db.Execute(
                    @"INSERT OR IGNORE INTO training_modules (
                        id, code, module_number, slug, default_title, difficulty,
                        estimated_minutes, is_mandatory, active_version, passing_score_pct,
                        cert_validity_days, status
                      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 80.0, 365, 'under_review');",
                    "FIRE_SAFETY_01", "FIRE_SAFETY_01", 1,
                    "fire-safety-evacuation", "Fire Safety & Emergency Evacuation",
                    "standard", 25);

                _db.Execute(
                    @"INSERT OR IGNORE INTO training_modules (
                        id, code, module_number, slug, default_title, difficulty,
                        estimated_minutes, is_mandatory, active_version, passing_score_pct,
                        cert_validity_days, status
                      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 80.0, 365, 'under_review');",
                    "GAS_CONFINED_02", "GAS_CONFINED_02", 2,
                    "gas-leak-confined-space", "Gas Leak & Confined Space Safety",
                    "advanced", 30);
            });
        }

        public void SetAppState(string key, string value)
        {
            var now = DateTime.UtcNow.ToString("o");
            _db.Execute(
                @"INSERT INTO local_app_state (key, value, updated_at)
                  VALUES (?, ?, ?)
                  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;",
                key, value, now);
        }

        public string GetAppState(string key, string defaultValue = null)
        {
            var rows = _db.Query("SELECT value FROM local_app_state WHERE key = ? LIMIT 1;", key);
            if (rows.Count == 0 || rows[0]["value"] == null) return defaultValue;
            return Convert.ToString(rows[0]["value"]);
        }

        public void SaveWorkerOfflineAndQueue(WorkerProfile worker)
        {
            if (string.IsNullOrWhiteSpace(worker.WorkerCode) || string.IsNullOrWhiteSpace(worker.FullName))
            {
                throw new ArgumentException("WorkerCode and FullName are required.");
            }

            var now = DateTime.UtcNow.ToString("o");
            worker.Id = string.IsNullOrEmpty(worker.Id) ? Guid.NewGuid().ToString() : worker.Id;
            worker.OrganizationId = string.IsNullOrEmpty(worker.OrganizationId) ? "local-offline-org" : worker.OrganizationId;
            worker.PreferredLocale = string.IsNullOrEmpty(worker.PreferredLocale) ? "en" : worker.PreferredLocale;
            worker.EmploymentStatus = string.IsNullOrEmpty(worker.EmploymentStatus) ? "active" : worker.EmploymentStatus;
            worker.ClientUpdatedAt = now;
            worker.SyncStatus = "pending";

            _db.RunInTransaction(() =>
            {
                _db.Execute(
                    @"INSERT INTO workers (id, organization_id, worker_code, full_name, department, site_location, job_role, preferred_locale, employment_status, client_updated_at, sync_status)
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                      ON CONFLICT(organization_id, worker_code) DO UPDATE SET
                        full_name = excluded.full_name,
                        department = excluded.department,
                        site_location = excluded.site_location,
                        job_role = excluded.job_role,
                        preferred_locale = excluded.preferred_locale,
                        client_updated_at = excluded.client_updated_at,
                        sync_status = 'pending';",
                    worker.Id,
                    worker.OrganizationId,
                    worker.WorkerCode.Trim(),
                    worker.FullName.Trim(),
                    worker.Department,
                    worker.SiteLocation,
                    worker.JobRole,
                    worker.PreferredLocale,
                    worker.EmploymentStatus,
                    worker.ClientUpdatedAt,
                    worker.SyncStatus);

                var workerPayload = JsonUtility.ToJson(new WorkerSyncPayload
                {
                    workerCode = worker.WorkerCode.Trim(),
                    fullName = worker.FullName.Trim(),
                    department = worker.Department,
                    siteLocation = worker.SiteLocation,
                    jobRole = worker.JobRole,
                    preferredLocale = worker.PreferredLocale
                });
                EnqueueOutbox("worker_upserted", "worker", worker.Id, workerPayload, now);
                SetAppState("active_worker_id", worker.Id);
            });
        }

        public WorkerProfile GetActiveWorker()
        {
            var activeId = GetAppState("active_worker_id");
            if (string.IsNullOrEmpty(activeId)) return null;

            var rows = _db.Query("SELECT * FROM workers WHERE id = ? LIMIT 1;", activeId);
            if (rows.Count == 0) return null;

            var r = rows[0];
            return new WorkerProfile
            {
                Id = Convert.ToString(r["id"]),
                OrganizationId = Convert.ToString(r["organization_id"]),
                WorkerCode = Convert.ToString(r["worker_code"]),
                FullName = Convert.ToString(r["full_name"]),
                Department = r["department"] as string,
                SiteLocation = r["site_location"] as string,
                JobRole = r["job_role"] as string,
                PreferredLocale = Convert.ToString(r["preferred_locale"]),
                EmploymentStatus = Convert.ToString(r["employment_status"]),
                ClientUpdatedAt = Convert.ToString(r["client_updated_at"]),
                SyncStatus = Convert.ToString(r["sync_status"]),
            };
        }

        public void SaveProgressCheckpoint(
            string workerId,
            string organizationId,
            string moduleId,
            string deliveryMode,
            string nextStatus,
            double completionPct,
            string completedStepsJson)
        {
            var now = DateTime.UtcNow.ToString("o");
            var clampedPct = Math.Max(0.0, Math.Min(100.0, completionPct));

            _db.RunInTransaction(() =>
            {
                var existing = _db.Query(
                    "SELECT id, status, completion_pct, started_at FROM training_progress WHERE worker_id = ? AND module_id = ? LIMIT 1;",
                    workerId, moduleId);

                var recordId = existing.Count > 0 ? Convert.ToString(existing[0]["id"]) : Guid.NewGuid().ToString();
                var currentStatus = existing.Count > 0 ? Convert.ToString(existing[0]["status"]) : "not_started";
                var currentPct = existing.Count > 0 ? Convert.ToDouble(existing[0]["completion_pct"]) : 0.0;
                var startedAt = existing.Count > 0 && existing[0]["started_at"] != null
                    ? Convert.ToString(existing[0]["started_at"])
                    : now;

                // Monotonic progress rule: never regress status or completion percentage
                var finalStatus = PickHigherStatus(currentStatus, nextStatus);
                var finalPct = Math.Max(currentPct, clampedPct);
                var completedAt = (finalStatus == "module_completed" || finalStatus == "certified") ? now : null;

                _db.Execute(
                    @"INSERT INTO training_progress (
                        id, worker_id, organization_id, module_id, content_version, delivery_mode,
                        status, completion_pct, completed_steps, started_at, completed_at, client_updated_at, sync_status
                      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, 'pending')
                      ON CONFLICT(worker_id, module_id) DO UPDATE SET
                        delivery_mode = excluded.delivery_mode,
                        status = excluded.status,
                        completion_pct = excluded.completion_pct,
                        completed_steps = excluded.completed_steps,
                        completed_at = COALESCE(training_progress.completed_at, excluded.completed_at),
                        client_updated_at = excluded.client_updated_at,
                        sync_status = 'pending';",
                    recordId, workerId, organizationId, moduleId, deliveryMode,
                    finalStatus, finalPct, completedStepsJson ?? "[]", startedAt, completedAt, now);

                var stepsJson = string.IsNullOrWhiteSpace(completedStepsJson) ? "[]" : completedStepsJson;
                StringArrayJsonWrapper stepsWrapper;
                try
                {
                    stepsWrapper = JsonUtility.FromJson<StringArrayJsonWrapper>("{\"Items\":" + stepsJson + "}");
                }
                catch (ArgumentException)
                {
                    stepsWrapper = null;
                }

                var payload = JsonUtility.ToJson(new ProgressSyncPayload
                {
                    workerId = workerId,
                    moduleCode = moduleId,
                    status = finalStatus,
                    completionPct = finalPct,
                    deliveryMode = string.IsNullOrWhiteSpace(deliveryMode) ? "fallback_3d" : deliveryMode,
                    completedSteps = stepsWrapper?.Items ?? Array.Empty<string>()
                });
                EnqueueOutbox("progress_updated", "training_progress", recordId, payload, now);
            });
        }

        public int GetPendingOutboxCount()
        {
            return _db.ExecuteScalar<int>(
                "SELECT COUNT(*) FROM sync_outbox WHERE status IN ('queued', 'in_flight');");
        }

        public int GetIssuedCertificateCount(string workerId)
        {
            return _db.ExecuteScalar<int>(
                "SELECT COUNT(*) FROM certificates WHERE worker_id = ? AND status IN ('active', 'pending_verification');",
                workerId);
        }

        public int GetCompletedModuleCount(string workerId)
        {
            return _db.ExecuteScalar<int>(
                "SELECT COUNT(*) FROM training_progress WHERE worker_id = ? AND status IN ('module_completed', 'certified');",
                workerId);
        }

        public int GetPendingAssessmentCount(string workerId)
        {
            return _db.ExecuteScalar<int>(
                "SELECT COUNT(*) FROM training_progress WHERE worker_id = ? AND status = 'module_completed';",
                workerId);
        }

        private void EnqueueOutbox(string eventType, string entityType, string entityId, string payloadJson, string timestamp)
        {
            _db.Execute(
                @"INSERT INTO sync_outbox (id, idempotency_key, event_type, entity_type, entity_id, payload_json, retry_count, status, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, 0, 'queued', ?, ?);",
                Guid.NewGuid().ToString(),
                Guid.NewGuid().ToString(),
                eventType,
                entityType,
                entityId,
                payloadJson,
                timestamp,
                timestamp);
        }

        private static string PickHigherStatus(string a, string b)
        {
            return StatusRank(b) > StatusRank(a) ? b : a;
        }

        private static int StatusRank(string status)
        {
            switch (status)
            {
                case "certified": return 4;
                case "module_completed": return 3;
                case "in_progress": return 2;
                default: return 1;
            }
        }
    }
}
