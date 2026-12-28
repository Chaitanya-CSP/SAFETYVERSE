using System;
using System.Security.Cryptography;
using System.Text;
using UnityEngine;
using SafetyVerse.Mobile.Database;

namespace SafetyVerse.Mobile.Certification
{
    /// <summary>
    /// Abstracts hardware/OS-backed device signing. On Android 10+, the private key
    /// lives inside Android Keystore and is NEVER exported or embedded in the APK.
    /// </summary>
    public interface IDeviceKeySigner
    {
        string KeyId { get; }
        string Algorithm { get; } // "ES256"
        byte[] SignPayloadUtf8(byte[] canonicalPayloadUtf8);
    }

    /// <summary>
    /// Issues compact SV1.&lt;payload&gt;.&lt;sig&gt; QR certificates offline using provisioned
    /// device credentials, enforces attempt-level eligibility, and queues sync.
    /// </summary>
    public sealed class OfflineCertificationService
    {
        private readonly ISqliteConnection _db;
        private readonly IDeviceKeySigner _signer;

        public OfflineCertificationService(ISqliteConnection db, IDeviceKeySigner signer)
        {
            _db = db ?? throw new ArgumentNullException(nameof(db));
            _signer = signer ?? throw new ArgumentNullException(nameof(signer));
        }

        public string IssueOfflineCertificate(
            string workerId,
            string orgId,
            string orgCode,
            string orgName,
            string workerCode,
            string workerName,
            string moduleId,
            string moduleCode,
            string moduleTitle,
            string attemptId,
            double scorePct,
            string locale,
            int validityDays,
            string issuerIdentity)
        {
            // Enforce strict passing + completion check before issuing any certificate
            var attemptRows = _db.Query(
                "SELECT passed_client FROM assessment_attempts WHERE id = ? AND worker_id = ? LIMIT 1;",
                attemptId, workerId);
            if (attemptRows.Count == 0 || Convert.ToInt32(attemptRows[0]["passed_client"]) != 1)
            {
                throw new InvalidOperationException("Cannot issue certificate: assessment attempt has not passed.");
            }

            // Duplicate check: one certificate per passing attempt
            var existingCount = _db.ExecuteScalar<int>(
                "SELECT COUNT(*) FROM certificates WHERE attempt_id = ?;", attemptId);
            if (existingCount > 0)
            {
                throw new InvalidOperationException("Duplicate certificate issuance blocked for this attempt.");
            }

            var now = DateTime.UtcNow;
            var expires = now.AddDays(validityDays);
            var certId = Guid.NewGuid().ToString();
            var certCode = $"SV-{now:yyyy}-{certId.Substring(0, 8).ToUpperInvariant()}";

            var canonicalJson = BuildCanonicalJson(
                _signer.Algorithm,
                certCode,
                expires.ToString("yyyy-MM-ddTHH:mm:ssZ"),
                now.ToString("yyyy-MM-ddTHH:mm:ssZ"),
                issuerIdentity,
                _signer.KeyId,
                locale,
                moduleCode,
                orgCode,
                "offline_device",
                scorePct,
                workerCode,
                workerName);

            var payloadBytes = Encoding.UTF8.GetBytes(canonicalJson);
            var sigBytes = _signer.SignPayloadUtf8(payloadBytes);
            var payloadSha256 = ComputeSha256Hex(payloadBytes);
            var sigB64Url = ToBase64Url(sigBytes);
            var envelope = $"SV1.{ToBase64Url(payloadBytes)}.{sigB64Url}";

            _db.RunInTransaction(() =>
            {
                _db.Execute(
                    @"INSERT INTO certificates (
                        id, certificate_code, organization_id, worker_id, module_id, attempt_id,
                        trusted_key_id, issuer_identity, worker_name_snapshot, worker_code_snapshot,
                        org_name_snapshot, module_title_snapshot, assessment_score_pct, locale_issued,
                        issued_at, expires_at, signature_algorithm, signed_payload_canonical,
                        signature_b64url, payload_sha256, issuance_origin, status, sync_status
                      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'offline_device', 'pending_verification', 'pending');",
                    certId, certCode, orgId, workerId, moduleId, attemptId,
                    _signer.KeyId, issuerIdentity, workerName, workerCode,
                    orgName, moduleTitle, scorePct, locale,
                    now.ToString("o"), expires.ToString("o"), _signer.Algorithm, canonicalJson,
                    sigB64Url, payloadSha256);

                var syncPayload = JsonUtility.ToJson(new CertificateSyncPayload
                {
                    workerId = workerId,
                    attemptId = attemptId,
                    envelope = envelope
                });
                _db.Execute(
                    @"INSERT INTO sync_outbox (id, idempotency_key, event_type, entity_type, entity_id, payload_json, status, created_at, updated_at)
                      VALUES (?, ?, 'certificate_issued', 'certificate', ?, ?, 'queued', ?, ?);",
                    Guid.NewGuid().ToString(), Guid.NewGuid().ToString(), certId, syncPayload,
                    now.ToString("o"), now.ToString("o"));
            });

            return envelope;
        }

        private static string BuildCanonicalJson(
            string alg, string cid, string exp, string iat, string iss, string kid,
            string loc, string mod, string org, string ori, double scr, string wid, string wnm)
        {
            return $"{{\"alg\":\"{Escape(alg)}\",\"cid\":\"{Escape(cid)}\",\"exp\":\"{Escape(exp)}\",\"iat\":\"{Escape(iat)}\",\"iss\":\"{Escape(iss)}\",\"kid\":\"{Escape(kid)}\",\"loc\":\"{Escape(loc)}\",\"mod\":\"{Escape(mod)}\",\"org\":\"{Escape(org)}\",\"ori\":\"{Escape(ori)}\",\"scr\":{scr.ToString(System.Globalization.CultureInfo.InvariantCulture)},\"ver\":1,\"wid\":\"{Escape(wid)}\",\"wnm\":\"{Escape(wnm)}\"}}";
        }

        private static string Escape(string s) => (s ?? string.Empty).Replace("\\", "\\\\").Replace("\"", "\\\"");

        private static string ComputeSha256Hex(byte[] data)
        {
            using (var sha = SHA256.Create())
            {
                var hash = sha.ComputeHash(data);
                var sb = new StringBuilder(hash.Length * 2);
                foreach (var b in hash) sb.Append(b.ToString("x2"));
                return sb.ToString();
            }
        }

        private static string ToBase64Url(byte[] data)
        {
            return Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        }
    }
}
