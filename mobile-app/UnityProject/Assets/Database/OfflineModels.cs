using System;
using System.Collections.Generic;

namespace SafetyVerse.Mobile.Database
{
    public enum DeliveryMode
    {
        AR,
        Fallback3D,
        Mixed
    }

    public enum ModuleProgressStatus
    {
        NotStarted,
        InProgress,
        ModuleCompleted,
        Certified
    }

    [Serializable]
    public sealed class WorkerProfile
    {
        public string Id;
        public string OrganizationId;
        public string WorkerCode;
        public string FullName;
        public string Department;
        public string SiteLocation;
        public string JobRole;
        public string PreferredLocale;
        public string EmploymentStatus;
        public string ClientUpdatedAt;
        public string SyncStatus;
    }

    [Serializable]
    public sealed class WorkerSyncPayload
    {
        public string workerCode;
        public string fullName;
        public string department;
        public string siteLocation;
        public string jobRole;
        public string preferredLocale;
    }

    [Serializable]
    public sealed class TrainingModuleInfo
    {
        public string Id;
        public string Code;
        public int ModuleNumber;
        public string Slug;
        public string DefaultTitle;
        public string Difficulty;
        public int EstimatedMinutes;
        public bool IsMandatory;
        public int ActiveVersion;
        public double PassingScorePct;
        public int CertValidityDays;
        public string Status;
    }

    [Serializable]
    public sealed class TrainingProgressRecord
    {
        public string Id;
        public string WorkerId;
        public string OrganizationId;
        public string ModuleId;
        public int ContentVersion;
        public string DeliveryMode;
        public string Status;
        public double CompletionPct;
        public string CompletedStepsJson;
        public double? BestScorePct;
        public string LastAttemptId;
        public string StartedAt;
        public string CompletedAt;
        public string ClientUpdatedAt;
        public string SyncStatus;
    }

    [Serializable]
    public sealed class ProgressSyncPayload
    {
        public string workerId;
        public string moduleCode;
        public string status;
        public double completionPct;
        public string deliveryMode;
        public string[] completedSteps;
    }

    [Serializable]
    public sealed class StringArrayJsonWrapper
    {
        public string[] Items;
    }

    [Serializable]
    public sealed class CertificateSyncPayload
    {
        public string workerId;
        public string attemptId;
        public string envelope;
    }

    [Serializable]
    public sealed class AssessmentResponseSyncPayload
    {
        public string questionCode;
        public string optionId;
        public List<string> optionIds = new List<string>();
        public List<string> orderedIds = new List<string>();
    }

    [Serializable]
    public sealed class AssessmentAttemptSyncPayload
    {
        public string workerId;
        public string moduleCode;
        public string localeUsed;
        public List<AssessmentResponseSyncPayload> rawResponses = new List<AssessmentResponseSyncPayload>();
        public double clientScorePct;
        public bool passedClient;
        public bool moduleCompleted;
        public int attemptNumber;
        public string shuffleSeed;
        public string startedAt;
        public string completedAt;
        public int durationSeconds;
    }

    [Serializable]
    public sealed class SyncOutboxEvent
    {
        public string Id;
        public string IdempotencyKey;
        public string EventType;
        public string EntityType;
        public string EntityId;
        public string PayloadJson;
        public int RetryCount;
        public string Status;
        public string CreatedAt;
        public string UpdatedAt;
    }
}
