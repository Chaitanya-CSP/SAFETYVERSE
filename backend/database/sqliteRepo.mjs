import { createHash, randomUUID } from 'node:crypto';
import { writeAuditLog } from './localStore.mjs';
import { processSyncPush } from '../synchronization/syncService.mjs';

export function createSqliteRepo(db) {
  return {
    kind: 'sqlite',
    close: async () => db.close(),
    healthCheck: async () => true,

    getTrustedKeys: async () =>
      db.prepare("SELECT key_id, key_scope, algorithm, public_key_spki_b64, key_fingerprint, status, valid_from, valid_until FROM trusted_public_keys WHERE status = 'active'").all(),

    verifyCertificate: async (code) => {
      const cert = db.prepare('SELECT * FROM certificates WHERE certificate_code = ? LIMIT 1').get(code);
      if (!cert) return null;
      const rev = db.prepare('SELECT reason_code, revoked_at FROM revoked_certificates WHERE certificate_id = ? LIMIT 1').get(cert.id);
      return { cert, rev: rev ?? null };
    },

    findUserByEmail: async (email) =>
      db.prepare('SELECT * FROM users WHERE email = ? AND is_active = 1 LIMIT 1').get(email.toLowerCase()),

    logAudit: async (entry) => writeAuditLog(db, entry),

    getActiveDevice: async (deviceCode) =>
      db.prepare("SELECT * FROM signing_devices WHERE device_code = ? AND status = 'active' LIMIT 1").get(deviceCode),

    getDeviceAuthKey: async (deviceCode, keyId) =>
      db.prepare("SELECT d.id AS device_id, d.organization_id, d.device_code, k.key_id, k.algorithm, k.public_key_spki_b64, k.valid_from, k.valid_until FROM signing_devices d JOIN trusted_public_keys k ON k.signing_device_id = d.id WHERE d.device_code = ? AND d.status = 'active' AND k.key_id = ? AND k.key_scope = 'device_issuer' AND k.status = 'active' AND k.valid_from <= ? AND k.valid_until > ? LIMIT 1").get(deviceCode, keyId, new Date().toISOString(), new Date().toISOString()),

    consumeDeviceNonce: async (deviceId, nonce, expiresAt) => {
      db.prepare('DELETE FROM device_request_nonces WHERE expires_at < ?').run(new Date().toISOString());
      const result = db.prepare('INSERT OR IGNORE INTO device_request_nonces (signing_device_id, nonce, expires_at, created_at) VALUES (?, ?, ?, ?)')
        .run(deviceId, nonce, expiresAt, new Date().toISOString());
      return result.changes === 1;
    },

    syncPush: async ({ device, events }) => processSyncPush({ db, device, events }),

    syncPull: async () => ({
      serverTime: new Date().toISOString(),
      modules: db.prepare('SELECT code, module_number, default_title, passing_score_pct, cert_validity_days, status FROM training_modules').all(),
      trustedKeys: db.prepare("SELECT key_id, key_scope, algorithm, public_key_spki_b64, status, valid_from, valid_until FROM trusted_public_keys WHERE status = 'active'").all(),
      revokedCertificates: db.prepare('SELECT certificate_code, reason_code, revoked_at FROM revoked_certificates').all(),
    }),

    getDashboardOverview: async (orgId) => {
      const totalWorkers = db.prepare('SELECT COUNT(*) AS c FROM workers WHERE organization_id = ?').get(orgId).c;
      const activeWorkers = db.prepare("SELECT COUNT(*) AS c FROM workers WHERE organization_id = ? AND employment_status = 'active'").get(orgId).c;
      const completedTrainings = db.prepare("SELECT COUNT(*) AS c FROM training_progress WHERE organization_id = ? AND status IN ('module_completed', 'certified')").get(orgId).c;
      const pendingTrainings = db.prepare("SELECT COUNT(*) AS c FROM training_progress WHERE organization_id = ? AND status = 'in_progress'").get(orgId).c;
      const attemptTotals = db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN passed_server = 1 THEN 1 ELSE 0 END) AS passes FROM assessment_attempts WHERE organization_id = ?').get(orgId);
      const passRatePct = attemptTotals.total > 0 ? Math.round((attemptTotals.passes / attemptTotals.total) * 1000) / 10 : null;
      const soonIso = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
      const expiringCertificates = db.prepare("SELECT COUNT(*) AS c FROM certificates WHERE organization_id = ? AND status = 'active' AND expires_at <= ?").get(orgId, soonIso).c;
      const revokedCertificates = db.prepare("SELECT COUNT(*) AS c FROM certificates WHERE organization_id = ? AND status = 'revoked'").get(orgId).c;

      return { totalWorkers, activeWorkers, completedTrainings, pendingTrainings, passRatePct, expiringCertificates, revokedCertificates, monthlyTrend: [] };
    },

    listWorkers: async (orgId, { q, status, dept }) => {
      let rows = db.prepare('SELECT * FROM workers WHERE organization_id = ? ORDER BY created_at DESC').all(orgId);
      if (q) rows = rows.filter((r) => r.worker_code.toLowerCase().includes(q) || r.full_name.toLowerCase().includes(q));
      if (status) rows = rows.filter((r) => r.employment_status === status);
      if (dept) rows = rows.filter((r) => (r.department || '').toLowerCase().includes(dept));
      return rows.map((w) => ({
        id: w.id,
        workerCode: w.worker_code,
        fullName: w.full_name,
        department: w.department,
        siteLocation: w.site_location,
        jobRole: w.job_role,
        preferredLocale: w.preferred_locale,
        employmentStatus: w.employment_status,
        completedModulesCount: db.prepare("SELECT COUNT(*) AS c FROM training_progress WHERE worker_id = ? AND status IN ('module_completed', 'certified')").get(w.id).c,
        pendingAssessmentsCount: db.prepare("SELECT COUNT(*) AS c FROM training_progress WHERE worker_id = ? AND status = 'module_completed'").get(w.id).c,
        lastActivityAt: w.updated_at,
      }));
    },

    createWorker: async (orgId, body) => {
      const dup = db.prepare('SELECT id FROM workers WHERE organization_id = ? AND worker_code = ?').get(orgId, body.workerCode);
      if (dup) return { conflict: true };
      const id = randomUUID();
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO workers (id, organization_id, worker_code, full_name, department, site_location, job_role, preferred_locale, employment_status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, orgId, body.workerCode, body.fullName, body.department ?? null, body.siteLocation ?? null, body.jobRole ?? null, body.preferredLocale, body.employmentStatus, now, now);
      return { conflict: false, worker: { id, ...body, completedModulesCount: 0, pendingAssessmentsCount: 0, lastActivityAt: now } };
    },

    getWorkerDetail: async (orgId, workerId) => {
      const w = db.prepare('SELECT * FROM workers WHERE id = ? AND organization_id = ? LIMIT 1').get(workerId, orgId);
      if (!w) return null;
      const progress = db.prepare('SELECT module_code AS moduleCode, module_code AS moduleTitle, delivery_mode AS deliveryMode, status, completion_pct AS completionPct, updated_at AS updatedAt FROM training_progress WHERE worker_id = ?').all(workerId);
      const attempts = db.prepare('SELECT id, module_code AS moduleCode, attempt_number AS attemptNumber, server_score_pct AS serverScorePct, passed_server AS passedServer, validation_status AS validationStatus, completed_at AS completedAt FROM assessment_attempts WHERE worker_id = ? ORDER BY started_at DESC').all(workerId);
      const certificates = db.prepare('SELECT id, certificate_code AS certificateCode, module_code AS moduleCode, assessment_score_pct AS assessmentScorePct, status, issued_at AS issuedAt, expires_at AS expiresAt FROM certificates WHERE worker_id = ? ORDER BY issued_at DESC').all(workerId);
      return {
        worker: {
          id: w.id,
          workerCode: w.worker_code,
          fullName: w.full_name,
          department: w.department,
          siteLocation: w.site_location,
          jobRole: w.job_role,
          preferredLocale: w.preferred_locale,
          employmentStatus: w.employment_status,
        },
        progress,
        attempts: attempts.map((a) => ({ ...a, passedServer: Boolean(a.passedServer) })),
        certificates,
      };
    },

    updateWorker: async (orgId, workerId, body) => {
      const existing = db.prepare('SELECT * FROM workers WHERE id = ? AND organization_id = ? LIMIT 1').get(workerId, orgId);
      if (!existing) return null;
      const now = new Date().toISOString();
      db.prepare(`
        UPDATE workers SET full_name = ?, department = ?, site_location = ?, job_role = ?, preferred_locale = ?, employment_status = ?, updated_at = ?
        WHERE id = ? AND organization_id = ?
      `).run(body.fullName, body.department ?? null, body.siteLocation ?? null, body.jobRole ?? null, body.preferredLocale, body.employmentStatus, now, workerId, orgId);
      return { id: workerId, workerCode: existing.worker_code, ...body };
    },

    listCertificates: async (orgId, { q, status }) => {
      let rows = db.prepare('SELECT * FROM certificates WHERE organization_id = ? ORDER BY issued_at DESC').all(orgId);
      if (q) rows = rows.filter((c) => c.certificate_code.toLowerCase().includes(q) || c.worker_code_snapshot.toLowerCase().includes(q) || c.worker_name_snapshot.toLowerCase().includes(q));
      if (status) rows = rows.filter((c) => c.status === status);
      return rows.map((c) => ({
        id: c.id,
        certificateCode: c.certificate_code,
        workerCode: c.worker_code_snapshot,
        workerName: c.worker_name_snapshot,
        orgName: c.org_name_snapshot,
        moduleCode: c.module_code,
        moduleTitle: c.module_title_snapshot,
        assessmentScorePct: c.assessment_score_pct,
        localeIssued: c.locale_issued,
        issuedAt: c.issued_at,
        expiresAt: c.expires_at,
        signatureAlgorithm: c.signature_algorithm,
        issuanceOrigin: c.issuance_origin,
        status: c.status,
      }));
    },

    revokeCertificate: async (orgId, certId, userId, reasonCode, reasonDetails) => {
      const cert = db.prepare('SELECT * FROM certificates WHERE id = ? AND organization_id = ? LIMIT 1').get(certId, orgId);
      if (!cert) return { notFound: true };
      if (cert.status === 'revoked') return { alreadyRevoked: true };
      const now = new Date().toISOString();
      db.prepare("UPDATE certificates SET status = 'revoked' WHERE id = ?").run(certId);
      db.prepare(`
        INSERT INTO revoked_certificates (id, certificate_id, certificate_code, reason_code, reason_details, revoked_by, revoked_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(randomUUID(), certId, cert.certificate_code, reasonCode, reasonDetails ?? null, userId, now);
      return { ok: true, certificateCode: cert.certificate_code };
    },

    registerDevice: async (orgId, body) => {
      const devId = randomUUID();
      const keyId = `dev-${devId.slice(0, 8)}`;
      const now = new Date().toISOString();
      const until = new Date(Date.now() + 730 * 86400 * 1000).toISOString();
      const fingerprint = createHash('sha256').update(Buffer.from(body.publicKeySpkiB64, 'base64')).digest('hex');

      db.prepare(`
        INSERT INTO signing_devices (id, organization_id, device_code, device_label, os_version, arcore_supported, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'active', ?)
      `).run(devId, orgId, body.deviceCode, body.deviceLabel ?? null, body.osVersion ?? null, body.arcoreSupported ? 1 : 0, now);

      db.prepare(`
        INSERT INTO trusted_public_keys (id, key_id, organization_id, signing_device_id, key_scope, algorithm, public_key_spki_b64, key_fingerprint, status, valid_from, valid_until)
        VALUES (?, ?, ?, ?, 'device_issuer', ?, ?, ?, 'active', ?, ?)
      `).run(randomUUID(), keyId, orgId, devId, body.algorithm, body.publicKeySpkiB64, fingerprint, now, until);

      return { deviceId: devId, keyId, status: 'active' };
    },

    getAnalytics: async (orgId) => {
      const attempts = db.prepare('SELECT passed_server FROM assessment_attempts WHERE organization_id = ?').all(orgId);
      const passCount = attempts.filter((a) => a.passed_server === 1).length;
      return { completionRatePct: null, passCount, failCount: attempts.length - passCount, byModule: [], competencyGaps: [], certificateExpiryBuckets: [] };
    },

    listAuditLogs: async (orgId, actionFilter) => {
      let rows = db.prepare('SELECT * FROM audit_logs WHERE organization_id = ? OR organization_id IS NULL ORDER BY created_at DESC LIMIT 100').all(orgId);
      if (actionFilter) rows = rows.filter((r) => r.action.toLowerCase().includes(actionFilter));
      return rows.map((r) => ({
        id: r.id,
        actorType: r.actor_type,
        actorLabel: r.actor_user_id ?? r.actor_device_id ?? 'system',
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id,
        createdAt: r.created_at,
        metadata: JSON.parse(r.metadata || '{}'),
      }));
    },
  };
}
