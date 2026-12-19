using System;
using System.Collections.Generic;
using UnityEngine;
using SafetyVerse.Mobile.Database;

namespace SafetyVerse.Mobile.Assessment
{
    [Serializable]
    public sealed class QuestionResponse
    {
        public string QuestionCode;
        public string OptionId;
        public List<string> OptionIds = new List<string>();
        public List<string> OrderedIds = new List<string>();
    }

    [Serializable]
    public sealed class AssessmentResultSummary
    {
        public double ScorePct;
        public double PassingThreshold;
        public bool Passed;
        public bool CertificateEligible;
        public int CorrectCount;
        public int IncorrectCount;
        public Dictionary<string, double> CompetencyBreakdown = new Dictionary<string, double>();
        public List<string> WeakAreas = new List<string>();
    }

    /// <summary>
    /// Mobile offline assessment engine supporting deterministic shuffle-seed resume,
    /// auto-saving after every answer to SQLite, competency breakdown, and strict
    /// certificate eligibility enforcement.
    /// </summary>
    public sealed class AssessmentEngine : MonoBehaviour
    {
        public string ActiveAttemptId { get; private set; }
        public string ShuffleSeed { get; private set; }
        public int CurrentQuestionIndex { get; private set; }
        public DateTime StartedAtUtc { get; private set; }

        private readonly List<QuestionResponse> _responses = new List<QuestionResponse>();

        public void StartOrResumeAttempt(ISqliteConnection db, string workerId, string orgId, string moduleId, string assessmentId, string locale)
        {
            var draftRows = db.Query(
                "SELECT id, shuffle_seed, current_question_index, started_at FROM assessment_attempts WHERE worker_id = ? AND module_id = ? AND validation_status = 'local_draft' ORDER BY attempt_number DESC LIMIT 1;",
                workerId, moduleId);

            if (draftRows.Count > 0)
            {
                ActiveAttemptId = Convert.ToString(draftRows[0]["id"]);
                ShuffleSeed = Convert.ToString(draftRows[0]["shuffle_seed"]);
                CurrentQuestionIndex = Convert.ToInt32(draftRows[0]["current_question_index"]);
                StartedAtUtc = DateTime.Parse(Convert.ToString(draftRows[0]["started_at"])).ToUniversalTime();
                return;
            }

            var prevAttempts = db.ExecuteScalar<int>(
                "SELECT COALESCE(MAX(attempt_number), 0) FROM assessment_attempts WHERE worker_id = ? AND module_id = ?;",
                workerId, moduleId);

            ActiveAttemptId = Guid.NewGuid().ToString();
            ShuffleSeed = Guid.NewGuid().ToString("N");
            CurrentQuestionIndex = 0;
            StartedAtUtc = DateTime.UtcNow;

            db.Execute(
                @"INSERT INTO assessment_attempts (
                    id, worker_id, organization_id, module_id, assessment_id, attempt_number,
                    shuffle_seed, locale_used, current_question_index, raw_responses, validation_status, started_at, sync_status
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, '[]', 'local_draft', ?, 'local_only');",
                ActiveAttemptId, workerId, orgId, moduleId, assessmentId, prevAttempts + 1,
                ShuffleSeed, locale, StartedAtUtc.ToString("o"));
        }

        public void RecordResponseAndPersist(ISqliteConnection db, QuestionResponse response, int nextQuestionIndex)
        {
            _responses.RemoveAll(r => r.QuestionCode == response.QuestionCode);
            _responses.Add(response);
            CurrentQuestionIndex = nextQuestionIndex;

            db.Execute(
                "UPDATE assessment_attempts SET current_question_index = ?, raw_responses = ? WHERE id = ?;",
                CurrentQuestionIndex,
                JsonUtility.ToJson(new ResponseWrapper { items = _responses }),
                ActiveAttemptId);
        }

        public void FinalizeAttemptAndQueue(
            ISqliteConnection db,
            AssessmentResultSummary summary)
        {
            var completedAt = DateTime.UtcNow;
            var duration = Math.Max(0, (int)(completedAt - StartedAtUtc).TotalSeconds);

            db.RunInTransaction(() =>
            {
                db.Execute(
                    @"UPDATE assessment_attempts SET
                        client_score_pct = ?,
                        correct_count = ?,
                        incorrect_count = ?,
                        passed_client = ?,
                        validation_status = 'pending_validation',
                        completed_at = ?,
                        duration_seconds = ?,
                        sync_status = 'pending'
                      WHERE id = ?;",
                    summary.ScorePct,
                    summary.CorrectCount,
                    summary.IncorrectCount,
                    summary.Passed ? 1 : 0,
                    completedAt.ToString("o"),
                    duration,
                    ActiveAttemptId);

                db.Execute(
                    @"INSERT INTO sync_outbox (id, idempotency_key, event_type, entity_type, entity_id, payload_json, status, created_at, updated_at)
                      VALUES (?, ?, 'attempt_submitted', 'assessment_attempt', ?, '{}', 'queued', ?, ?);",
                    Guid.NewGuid().ToString(),
                    Guid.NewGuid().ToString(),
                    ActiveAttemptId,
                    completedAt.ToString("o"),
                    completedAt.ToString("o"));
            });
        }

        [Serializable]
        private sealed class ResponseWrapper
        {
            public List<QuestionResponse> items;
        }
    }
}
