import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { scoreAssessmentAttempt } from '../assessments/engine.mjs';
import { generateSigningKeyPair, sha256Hex, signCertificatePayload, verifyCertificateOffline } from '../certification/sv1Crypto.mjs';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUESTION_BANKS = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../assessments/question_banks.json'), 'utf8'),
);

const STATUS_RANK = { not_started: 1, in_progress: 2, module_completed: 3, certified: 4 };

export function createPgRepo(connectionString) {
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  const logAudit = async ({ organizationId = null, actorUserId = null, actorDeviceId = null, actorType, action, targetType, targetId = null, metadata = {} }) => {
    await pool.query(
      `INSERT INTO audit_logs (organization_id, actor_user_id, actor_device_id, actor_type, action, target_type, target_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [organizationId, actorUserId, actorDeviceId, actorType, action, targetType, targetId, JSON.stringify(metadata)],
    );
  };

  return {
    kind: 'postgres',
    pool,
    close: async () => pool.end(),
    healthCheck: async () => {
      await pool.query('SELECT 1');
      return true;
    },

    getTrustedKeys: async () => {
      const { rows } = await pool.query(
        `SELECT key_id, key_scope, algorithm, public_key_spki_b64, key_fingerprint, status, valid_from, valid_until
         FROM trusted_public_keys WHERE status = 'active'`,
      );
      return rows;
    },

    verifyCertificate: async (code) => {
      const { rows } = await pool.query(
        `SELECT c.*, tm.code AS module_code
         FROM certificates c
         JOIN training_modules tm ON tm.id = c.module_id
         WHERE c.certificate_code = $1 LIMIT 1`,
        [code],
      );
      if (rows.length === 0) return null;
      const rev = await pool.query(
        'SELECT reason_code, revoked_at FROM revoked_certificates WHERE certificate_id = $1 LIMIT 1',
        [rows[0].id],
      );
      return { cert: rows[0], rev: rev.rows[0] ?? null };
    },

    findUserByEmail: async (email) => {
      const { rows } = await pool.query(
        `SELECT u.*, r.code AS role_code
         FROM users u
         JOIN admin_roles r ON r.id = u.role_id
         WHERE LOWER(u.email) = LOWER($1) AND u.is_active = TRUE LIMIT 1`,
        [email],
      );
      return rows[0] ?? null;
    },

    logAudit,

    getActiveDevice: async (deviceCode) => {
      const { rows } = await pool.query(
        "SELECT * FROM signing_devices WHERE device_code = $1 AND status = 'active' LIMIT 1",
        [deviceCode],
      );
      return rows[0] ?? null;
    },

    getDeviceAuthKey: async (deviceCode, keyId) => {
      const { rows } = await pool.query(
        "SELECT d.id AS device_id, d.organization_id, d.device_code, k.key_id, k.algorithm, k.public_key_spki_b64, k.valid_from, k.valid_until FROM signing_devices d JOIN trusted_public_keys k ON k.signing_device_id = d.id WHERE d.device_code = $1 AND d.status = 'active' AND k.key_id = $2 AND k.key_scope = 'device_issuer' AND k.status = 'active' AND k.valid_from <= NOW() AND k.valid_until > NOW() LIMIT 1",
        [deviceCode, keyId],
      );
      return rows[0] ?? null;
    },

    consumeDeviceNonce: async (deviceId, nonce, expiresAt) => {
      await pool.query('DELETE FROM device_request_nonces WHERE expires_at < NOW()');
      const result = await pool.query(
        'INSERT INTO device_request_nonces (signing_device_id, nonce, expires_at) VALUES ($1, $2, $3) ON CONFLICT (signing_device_id, nonce) DO NOTHING RETURNING nonce',
        [deviceId, nonce, expiresAt],
      );
      return result.rows.length === 1;
    },

    syncPush: async ({ device, events }) => {
      const results = [];
      const now = new Date().toISOString();

      for (const evt of events) {
        const dup = await pool.query(
          'SELECT processing_status FROM sync_events WHERE signing_device_id = $1 AND idempotency_key = $2 LIMIT 1',
          [device.id, evt.idempotencyKey],
        );
        if (dup.rows.length > 0) {
          results.push({ idempotencyKey: evt.idempotencyKey, status: 'duplicate' });
          continue;
        }

        try {
          let outcome = { idempotencyKey: evt.idempotencyKey, status: 'accepted' };

          if (evt.eventType === 'worker_upserted') {
            const p = evt.payload;
            await pool.query(
              `INSERT INTO workers (id, organization_id, worker_code, full_name, department, site_location, job_role, preferred_locale, client_updated_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
               ON CONFLICT (organization_id, worker_code) DO UPDATE SET
                 full_name = EXCLUDED.full_name,
                 department = EXCLUDED.department,
                 site_location = EXCLUDED.site_location,
                 job_role = EXCLUDED.job_role,
                 preferred_locale = EXCLUDED.preferred_locale,
                 client_updated_at = EXCLUDED.client_updated_at`,
              [evt.entityId, device.organization_id, p.workerCode, p.fullName, p.department ?? null, p.siteLocation ?? null, p.jobRole ?? null, p.preferredLocale ?? 'en', evt.clientCreatedAt],
            );
          } else if (evt.eventType === 'progress_updated') {
            const p = evt.payload;
            const mod = await pool.query('SELECT id FROM training_modules WHERE code = $1 LIMIT 1', [p.moduleCode]);
            if (mod.rows.length === 0) throw { code: 'UNKNOWN_MODULE', message: `Unknown module ${p.moduleCode}` };
            const moduleId = mod.rows[0].id;

            const existing = await pool.query(
              'SELECT id, status, completion_pct, completed_steps FROM training_progress WHERE worker_id = $1 AND module_id = $2 LIMIT 1',
              [p.workerId, moduleId],
            );
            const ex = existing.rows[0];
            const finalStatus = !ex || (STATUS_RANK[p.status] ?? 1) >= (STATUS_RANK[ex.status] ?? 1) ? p.status : ex.status;
            const finalPct = Math.max(Number(ex?.completion_pct ?? 0), Number(p.completionPct ?? 0));
            const mergedSteps = Array.from(new Set([...(ex?.completed_steps ?? []), ...(Array.isArray(p.completedSteps) ? p.completedSteps : [])]));

            await pool.query(
              `INSERT INTO training_progress (id, worker_id, organization_id, module_id, delivery_mode, status, completion_pct, completed_steps, client_updated_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
               ON CONFLICT (worker_id, module_id) DO UPDATE SET
                 delivery_mode = EXCLUDED.delivery_mode,
                 status = EXCLUDED.status,
                 completion_pct = EXCLUDED.completion_pct,
                 completed_steps = EXCLUDED.completed_steps,
                 client_updated_at = EXCLUDED.client_updated_at`,
              [evt.entityId, p.workerId, device.organization_id, moduleId, p.deliveryMode ?? 'fallback_3d', finalStatus, finalPct, JSON.stringify(mergedSteps), evt.clientCreatedAt],
            );
          } else if (evt.eventType === 'attempt_submitted') {
            const p = evt.payload;
            const bank = QUESTION_BANKS.modules[p.moduleCode];
            if (!bank) throw { code: 'UNKNOWN_MODULE', message: `Unknown module ${p.moduleCode}` };
            const mod = await pool.query('SELECT id FROM training_modules WHERE code = $1 LIMIT 1', [p.moduleCode]);
            const moduleId = mod.rows[0].id;
            const assess = await pool.query('SELECT id FROM assessments WHERE module_id = $1 AND is_active = TRUE LIMIT 1', [moduleId]);
            let assessmentId = assess.rows[0]?.id;
            if (!assessmentId) {
              const insA = await pool.query('INSERT INTO assessments (module_id, version) VALUES ($1, 1) RETURNING id', [moduleId]);
              assessmentId = insA.rows[0].id;
            }

            const serverEval = scoreAssessmentAttempt({
              moduleBank: bank,
              responses: p.rawResponses,
              locale: p.localeUsed ?? 'en',
              moduleCompleted: Boolean(p.moduleCompleted ?? true),
            });
            const clientScore = Number(p.clientScorePct ?? 0);
            const mismatch = Math.abs(clientScore - serverEval.scorePct) > 0.01 || Boolean(p.passedClient) !== serverEval.passed;
            const validationStatus = mismatch ? 'score_mismatch' : 'verified';

            await pool.query(
              `INSERT INTO assessment_attempts (
                id, worker_id, organization_id, module_id, assessment_id, signing_device_id,
                attempt_number, shuffle_seed, locale_used, raw_responses, client_score_pct, server_score_pct,
                correct_count, incorrect_count, competency_breakdown, passed_client, passed_server,
                validation_status, started_at, completed_at, duration_seconds, synced_at
              ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15::jsonb,$16,$17,$18,$19,$20,$21,NOW())`,
              [
                evt.entityId, p.workerId, device.organization_id, moduleId, assessmentId, device.id,
                p.attemptNumber ?? 1, p.shuffleSeed ?? 'seed', p.localeUsed ?? 'en', JSON.stringify(p.rawResponses ?? []),
                clientScore, serverEval.scorePct, serverEval.correctCount, serverEval.incorrectCount,
                JSON.stringify(serverEval.competencyBreakdown), Boolean(p.passedClient), serverEval.passed,
                validationStatus, p.startedAt ?? evt.clientCreatedAt, p.completedAt ?? now, p.durationSeconds ?? 0,
              ],
            );

            if (mismatch) {
              await logAudit({
                organizationId: device.organization_id,
                actorDeviceId: device.id,
                actorType: 'device',
                action: 'sync.score_mismatch',
                targetType: 'assessment_attempt',
                targetId: evt.entityId,
                metadata: { clientScore, serverScore: serverEval.scorePct },
              });
            }

            outcome = {
              idempotencyKey: evt.idempotencyKey,
              status: 'accepted',
              serverValidation: { serverScorePct: serverEval.scorePct, passedServer: serverEval.passed, validationStatus },
            };
          } else if (evt.eventType === 'certificate_issued') {
            const p = evt.payload;
            const attRes = await pool.query(
              'SELECT id, module_id, passed_server, validation_status, server_score_pct FROM assessment_attempts WHERE id = $1 LIMIT 1',
              [p.attemptId],
            );
            const attempt = attRes.rows[0];
            if (!attempt || !attempt.passed_server) throw { code: 'ATTEMPT_NOT_PASSED', message: 'Attempt has not passed on server.' };

            const { rows: keyRows } = await pool.query('SELECT key_id, algorithm, public_key_spki_b64, status FROM trusted_public_keys');
            const trustedMap = new Map(keyRows.map((k) => [k.key_id, { algorithm: k.algorithm, publicKeySpkiB64: k.public_key_spki_b64, status: k.status }]));
            const verifyRes = await verifyCertificateOffline({ envelope: p.envelope, trustedKeysByKid: trustedMap, now: new Date() });
            if (!verifyRes.valid) throw { code: `CERT_${verifyRes.status}`, message: `Signature failed (${verifyRes.status})` };

            const payload = verifyRes.payload;
            const payloadSha = sha256Hex(Buffer.from(JSON.stringify(payload), 'utf8'));
            const [, , sigB64Url] = p.envelope.split('.');
            const modRow = await pool.query('SELECT default_title FROM training_modules WHERE id = $1', [attempt.module_id]);
            const orgRow = await pool.query('SELECT name FROM organizations WHERE id = $1', [device.organization_id]);

            await pool.query(
              `INSERT INTO certificates (
                id, certificate_code, organization_id, worker_id, module_id, attempt_id,
                signing_device_id, trusted_key_id, issuer_identity, worker_name_snapshot,
                worker_code_snapshot, org_name_snapshot, module_title_snapshot,
                assessment_score_pct, locale_issued, issued_at, expires_at,
                signature_algorithm, signed_payload_canonical, signature_b64url,
                payload_sha256, issuance_origin, status
              ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`,
              [
                evt.entityId, payload.cid, device.organization_id, p.workerId, attempt.module_id, p.attemptId,
                device.id, payload.kid, payload.iss, payload.wnm, payload.wid,
                orgRow.rows[0]?.name ?? payload.org, modRow.rows[0]?.default_title ?? payload.mod,
                attempt.server_score_pct, payload.loc, payload.iat, payload.exp,
                payload.alg, JSON.stringify(payload), sigB64Url, payloadSha, payload.ori,
                attempt.validation_status === 'verified' ? 'active' : 'pending_verification',
              ],
            );
          }

          await pool.query(
            `INSERT INTO sync_events (organization_id, signing_device_id, idempotency_key, event_type, entity_type, entity_id, payload, client_created_at, processing_status)
             VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)`,
            [device.organization_id, device.id, evt.idempotencyKey, evt.eventType, evt.entityType, evt.entityId, JSON.stringify(evt.payload), evt.clientCreatedAt, outcome.status],
          );
          results.push(outcome);
        } catch (err) {
          const code = err?.code ?? 'SYNC_EVENT_REJECTED';
          const msg = err?.message ?? 'Sync event failed validation.';
          await pool.query(
            `INSERT INTO sync_events (organization_id, signing_device_id, idempotency_key, event_type, entity_type, entity_id, payload, client_created_at, processing_status, error_code, error_message)
             VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'rejected',$9,$10)`,
            [device.organization_id, device.id, evt.idempotencyKey, evt.eventType, evt.entityType, evt.entityId, JSON.stringify(evt.payload), evt.clientCreatedAt, code, msg],
          );
          results.push({ idempotencyKey: evt.idempotencyKey, status: 'rejected', errorCode: code, errorMessage: msg });
        }
      }

      return { serverTime: now, results };
    },

    syncPull: async () => {
      const modules = (await pool.query('SELECT code, module_number, default_title, passing_score_pct, cert_validity_days, status FROM training_modules')).rows;
      const trustedKeys = (await pool.query("SELECT key_id, key_scope, algorithm, public_key_spki_b64, status, valid_from, valid_until FROM trusted_public_keys WHERE status = 'active'")).rows;
      const revokedCertificates = (await pool.query('SELECT certificate_code, reason_code, revoked_at FROM revoked_certificates')).rows;
      return { serverTime: new Date().toISOString(), modules, trustedKeys, revokedCertificates };
    },

    getDashboardOverview: async (orgId) => {
      const w = (await pool.query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE employment_status='active')::int AS active FROM workers WHERE organization_id = $1", [orgId])).rows[0];
      const tp = (await pool.query("SELECT COUNT(*) FILTER (WHERE status IN ('module_completed','certified'))::int AS completed, COUNT(*) FILTER (WHERE status='in_progress')::int AS pending FROM training_progress WHERE organization_id = $1", [orgId])).rows[0];
      const att = (await pool.query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE passed_server = TRUE)::int AS passes FROM assessment_attempts WHERE organization_id = $1", [orgId])).rows[0];
      const cert = (await pool.query("SELECT COUNT(*) FILTER (WHERE status='active' AND expires_at <= NOW() + INTERVAL '30 days')::int AS expiring, COUNT(*) FILTER (WHERE status='revoked')::int AS revoked FROM certificates WHERE organization_id = $1", [orgId])).rows[0];

      const trendRows = (
        await pool.query(
          `SELECT TO_CHAR(DATE_TRUNC('month', completed_at), 'YYYY-MM') AS month,
                  COUNT(*)::int AS completions,
                  COUNT(*) FILTER (WHERE passed_server = TRUE)::int AS passes,
                  COUNT(*) FILTER (WHERE passed_server = FALSE)::int AS fails
           FROM assessment_attempts
           WHERE organization_id = $1 AND completed_at IS NOT NULL
           GROUP BY 1
           ORDER BY 1 ASC`,
          [orgId],
        )
      ).rows;

      return {
        totalWorkers: w.total,
        activeWorkers: w.active,
        completedTrainings: tp.completed,
        pendingTrainings: tp.pending,
        passRatePct: att.total > 0 ? Math.round((att.passes / att.total) * 1000) / 10 : null,
        expiringCertificates: cert.expiring,
        revokedCertificates: cert.revoked,
        monthlyTrend: trendRows,
      };
    },

    listWorkers: async (orgId, { q, status, dept }) => {
      const { rows } = await pool.query(
        `SELECT w.*,
           (SELECT COUNT(*)::int FROM training_progress tp WHERE tp.worker_id = w.id AND tp.status IN ('module_completed','certified')) AS completed_cnt,
           (SELECT COUNT(*)::int FROM training_progress tp WHERE tp.worker_id = w.id AND tp.status = 'module_completed') AS pending_cnt
         FROM workers w
         WHERE w.organization_id = $1
         ORDER BY w.created_at DESC`,
        [orgId],
      );
      let filtered = rows;
      if (q) filtered = filtered.filter((r) => r.worker_code.toLowerCase().includes(q) || r.full_name.toLowerCase().includes(q));
      if (status) filtered = filtered.filter((r) => r.employment_status === status);
      if (dept) filtered = filtered.filter((r) => (r.department || '').toLowerCase().includes(dept));

      return filtered.map((w) => ({
        id: w.id,
        workerCode: w.worker_code,
        fullName: w.full_name,
        department: w.department,
        siteLocation: w.site_location,
        jobRole: w.job_role,
        preferredLocale: w.preferred_locale,
        employmentStatus: w.employment_status,
        completedModulesCount: w.completed_cnt,
        pendingAssessmentsCount: w.pending_cnt,
        lastActivityAt: w.updated_at,
      }));
    },

    createWorker: async (orgId, body) => {
      const dup = await pool.query('SELECT id FROM workers WHERE organization_id = $1 AND worker_code = $2', [orgId, body.workerCode]);
      if (dup.rows.length > 0) return { conflict: true };
      const { rows } = await pool.query(
        `INSERT INTO workers (organization_id, worker_code, full_name, department, site_location, job_role, preferred_locale, employment_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [orgId, body.workerCode, body.fullName, body.department ?? null, body.siteLocation ?? null, body.jobRole ?? null, body.preferredLocale, body.employmentStatus],
      );
      const w = rows[0];
      return { conflict: false, worker: { id: w.id, ...body, completedModulesCount: 0, pendingAssessmentsCount: 0, lastActivityAt: w.updated_at } };
    },

    getWorkerDetail: async (orgId, workerId) => {
      const wRes = await pool.query('SELECT * FROM workers WHERE id = $1 AND organization_id = $2 LIMIT 1', [workerId, orgId]);
      if (wRes.rows.length === 0) return null;
      const w = wRes.rows[0];
      const progress = (
        await pool.query(
          `SELECT tm.code AS "moduleCode", tm.default_title AS "moduleTitle", tp.delivery_mode AS "deliveryMode",
                  tp.status, tp.completion_pct AS "completionPct", tp.updated_at AS "updatedAt"
           FROM training_progress tp
           JOIN training_modules tm ON tm.id = tp.module_id
           WHERE tp.worker_id = $1`,
          [workerId],
        )
      ).rows;
      const attempts = (
        await pool.query(
          `SELECT aa.id, tm.code AS "moduleCode", aa.attempt_number AS "attemptNumber",
                  aa.server_score_pct AS "serverScorePct", aa.passed_server AS "passedServer",
                  aa.validation_status AS "validationStatus", aa.completed_at AS "completedAt"
           FROM assessment_attempts aa
           JOIN training_modules tm ON tm.id = aa.module_id
           WHERE aa.worker_id = $1
           ORDER BY aa.started_at DESC`,
          [workerId],
        )
      ).rows;
      const certificates = (
        await pool.query(
          `SELECT c.id, c.certificate_code AS "certificateCode", tm.code AS "moduleCode",
                  c.assessment_score_pct AS "assessmentScorePct", c.status, c.issued_at AS "issuedAt", c.expires_at AS "expiresAt"
           FROM certificates c
           JOIN training_modules tm ON tm.id = c.module_id
           WHERE c.worker_id = $1
           ORDER BY c.issued_at DESC`,
          [workerId],
        )
      ).rows;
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
        attempts,
        certificates,
      };
    },

    updateWorker: async (orgId, workerId, body) => {
      const { rows } = await pool.query(
        `UPDATE workers
         SET full_name = $1, department = $2, site_location = $3, job_role = $4,
             preferred_locale = $5, employment_status = $6
         WHERE id = $7 AND organization_id = $8
         RETURNING *`,
        [body.fullName, body.department ?? null, body.siteLocation ?? null, body.jobRole ?? null, body.preferredLocale, body.employmentStatus, workerId, orgId],
      );
      if (rows.length === 0) return null;
      const w = rows[0];
      return {
        id: w.id,
        workerCode: w.worker_code,
        fullName: w.full_name,
        department: w.department,
        siteLocation: w.site_location,
        jobRole: w.job_role,
        preferredLocale: w.preferred_locale,
        employmentStatus: w.employment_status,
      };
    },

    submitWebAssessment: async (orgId, userId, { workerId, moduleCode, localeUsed, rawResponses }) => {
      const bank = QUESTION_BANKS.modules[moduleCode];
      if (!bank) throw { code: 'UNKNOWN_MODULE', message: `Unknown module ${moduleCode}` };

      const wRes = await pool.query('SELECT * FROM workers WHERE id = $1 AND organization_id = $2 LIMIT 1', [workerId, orgId]);
      if (wRes.rows.length === 0) return null;
      const worker = wRes.rows[0];

      const modRes = await pool.query('SELECT * FROM training_modules WHERE code = $1 LIMIT 1', [moduleCode]);
      const mod = modRes.rows[0];
      const orgRes = await pool.query('SELECT * FROM organizations WHERE id = $1 LIMIT 1', [orgId]);
      const org = orgRes.rows[0];

      let assessRes = await pool.query('SELECT id FROM assessments WHERE module_id = $1 AND is_active = TRUE LIMIT 1', [mod.id]);
      let assessmentId = assessRes.rows[0]?.id;
      if (!assessmentId) {
        assessmentId = (await pool.query('INSERT INTO assessments (module_id, version) VALUES ($1, 1) RETURNING id', [mod.id])).rows[0].id;
      }

      const prevAtt = (await pool.query('SELECT COALESCE(MAX(attempt_number), 0)::int AS max_num FROM assessment_attempts WHERE worker_id = $1 AND module_id = $2', [workerId, mod.id])).rows[0].max_num;
      const evalRes = scoreAssessmentAttempt({ moduleBank: bank, responses: rawResponses, locale: localeUsed, moduleCompleted: true });
      const attemptId = randomUUID();
      const now = new Date().toISOString();

      await pool.query(
        `INSERT INTO assessment_attempts (
          id, worker_id, organization_id, module_id, assessment_id, attempt_number,
          shuffle_seed, locale_used, raw_responses, client_score_pct, server_score_pct,
          correct_count, incorrect_count, competency_breakdown, passed_client, passed_server,
          validation_status, started_at, completed_at, duration_seconds, synced_at
        ) VALUES ($1,$2,$3,$4,$5,$6,'web-portal',$7,$8::jsonb,$9,$10,$11,$12,$13::jsonb,$14,$15,'verified',NOW(),NOW(),60,NOW())`,
        [
          attemptId, workerId, orgId, mod.id, assessmentId, prevAtt + 1,
          localeUsed, JSON.stringify(rawResponses), evalRes.scorePct, evalRes.scorePct,
          evalRes.correctCount, evalRes.incorrectCount, JSON.stringify(evalRes.competencyBreakdown),
          evalRes.passed, evalRes.passed,
        ],
      );

      const nextStatus = evalRes.passed ? 'certified' : 'in_progress';
      await pool.query(
        `INSERT INTO training_progress (worker_id, organization_id, module_id, delivery_mode, status, completion_pct, completed_steps, best_score_pct, last_attempt_id, started_at, completed_at, client_updated_at)
         VALUES ($1,$2,$3,'fallback_3d',$4,$5,'["web_assessment"]'::jsonb,$6,$7,NOW(),$8,NOW())
         ON CONFLICT (worker_id, module_id) DO UPDATE SET
           status = CASE WHEN training_progress.status = 'certified' THEN 'certified' ELSE EXCLUDED.status END,
           completion_pct = GREATEST(training_progress.completion_pct, EXCLUDED.completion_pct),
           best_score_pct = GREATEST(COALESCE(training_progress.best_score_pct, 0), EXCLUDED.best_score_pct),
           last_attempt_id = EXCLUDED.last_attempt_id,
           completed_at = COALESCE(training_progress.completed_at, EXCLUDED.completed_at),
           client_updated_at = NOW()`,
        [workerId, orgId, mod.id, nextStatus, evalRes.passed ? 100 : 75, evalRes.scorePct, attemptId, evalRes.passed ? now : null],
      );

      let certificate = null;
      if (evalRes.passed) {
        const kp = await generateSigningKeyPair('ES256');
        const keyId = `web-${randomUUID().slice(0, 8)}`;
        const until = new Date(Date.now() + mod.cert_validity_days * 86400 * 1000).toISOString();
        await pool.query(
          `INSERT INTO trusted_public_keys (key_id, organization_id, key_scope, algorithm, public_key_spki_b64, key_fingerprint, status, valid_from, valid_until)
           VALUES ($1,$2,'root_issuer','ES256',$3,$4,'active',NOW(),$5)`,
          [keyId, orgId, kp.publicKeySpkiB64, kp.fingerprint, until],
        );
        const certCode = `SV-2026-${randomUUID().slice(0, 6).toUpperCase()}`;
        const signed = await signCertificatePayload({
          ver: 1, alg: 'ES256', kid: keyId, cid: certCode,
          wid: worker.worker_code, wnm: worker.full_name, org: org.code,
          iss: 'safetyverse-web-portal', mod: moduleCode, scr: evalRes.scorePct,
          loc: localeUsed, iat: now.slice(0, 19) + 'Z', exp: until.slice(0, 19) + 'Z',
          ori: 'online_server',
        }, kp.privateKey);
        const [, , sigB64Url] = signed.envelope.split('.');
        await pool.query(
          `INSERT INTO certificates (
            certificate_code, organization_id, worker_id, module_id, attempt_id,
            trusted_key_id, issuer_identity, worker_name_snapshot, worker_code_snapshot,
            org_name_snapshot, module_title_snapshot, assessment_score_pct, locale_issued,
            issued_at, expires_at, signature_algorithm, signed_payload_canonical,
            signature_b64url, payload_sha256, issuance_origin, status
          ) VALUES ($1,$2,$3,$4,$5,$6,'safetyverse-web-portal',$7,$8,$9,$10,$11,$12,NOW(),$13,'ES256',$14,$15,$16,'online_server','active')`,
          [
            certCode, orgId, workerId, mod.id, attemptId, keyId,
            worker.full_name, worker.worker_code, org.name, mod.default_title,
            evalRes.scorePct, localeUsed, until, signed.canonicalJson, sigB64Url, signed.payloadSha256,
          ],
        );
        certificate = { certificateCode: certCode, envelope: signed.envelope, publicKeySpkiB64: kp.publicKeySpkiB64 };
      }

      await logAudit({
        organizationId: orgId,
        actorUserId: userId,
        actorType: 'user',
        action: 'assessment.submitted_web',
        targetType: 'worker',
        targetId: workerId,
        metadata: { moduleCode, scorePct: evalRes.scorePct, passed: evalRes.passed, certificateCode: certificate?.certificateCode ?? null },
      });

      return { evaluation: evalRes, certificate };
    },

    listCertificates: async (orgId, { q, status }) => {
      const { rows } = await pool.query(
        `SELECT c.*, tm.code AS module_code
         FROM certificates c
         JOIN training_modules tm ON tm.id = c.module_id
         WHERE c.organization_id = $1
         ORDER BY c.issued_at DESC`,
        [orgId],
      );
      let filtered = rows;
      if (q) filtered = filtered.filter((c) => c.certificate_code.toLowerCase().includes(q) || c.worker_code_snapshot.toLowerCase().includes(q) || c.worker_name_snapshot.toLowerCase().includes(q));
      if (status) filtered = filtered.filter((c) => c.status === status);

      return filtered.map((c) => ({
        id: c.id,
        certificateCode: c.certificate_code,
        workerCode: c.worker_code_snapshot,
        workerName: c.worker_name_snapshot,
        orgName: c.org_name_snapshot,
        moduleCode: c.module_code,
        moduleTitle: c.module_title_snapshot,
        assessmentScorePct: Number(c.assessment_score_pct),
        localeIssued: c.locale_issued,
        issuedAt: c.issued_at,
        expiresAt: c.expires_at,
        signatureAlgorithm: c.signature_algorithm,
        issuanceOrigin: c.issuance_origin,
        status: c.status,
      }));
    },

    revokeCertificate: async (orgId, certId, userId, reasonCode, reasonDetails) => {
      const { rows } = await pool.query('SELECT * FROM certificates WHERE id = $1 AND organization_id = $2 LIMIT 1', [certId, orgId]);
      if (rows.length === 0) return { notFound: true };
      if (rows[0].status === 'revoked') return { alreadyRevoked: true };
      await pool.query("UPDATE certificates SET status = 'revoked' WHERE id = $1", [certId]);
      await pool.query(
        `INSERT INTO revoked_certificates (certificate_id, certificate_code, reason_code, reason_details, revoked_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [certId, rows[0].certificate_code, reasonCode, reasonDetails ?? null, userId],
      );
      return { ok: true, certificateCode: rows[0].certificate_code };
    },

    registerDevice: async (orgId, body) => {
      const keyId = `dev-${randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      const until = new Date(Date.now() + 730 * 86400 * 1000).toISOString();
      const fingerprint = createHash('sha256').update(Buffer.from(body.publicKeySpkiB64, 'base64')).digest('hex');

      const dev = await pool.query(
        `INSERT INTO signing_devices (organization_id, device_code, device_label, os_version, arcore_supported, status)
         VALUES ($1,$2,$3,$4,$5,'active') RETURNING id`,
        [orgId, body.deviceCode, body.deviceLabel ?? null, body.osVersion ?? null, Boolean(body.arcoreSupported)],
      );
      const devId = dev.rows[0].id;
      await pool.query(
        `INSERT INTO trusted_public_keys (key_id, organization_id, signing_device_id, key_scope, algorithm, public_key_spki_b64, key_fingerprint, status, valid_from, valid_until)
         VALUES ($1,$2,$3,'device_issuer',$4,$5,$6,'active',$7,$8)`,
        [keyId, orgId, devId, body.algorithm, body.publicKeySpkiB64, fingerprint, now, until],
      );
      return { deviceId: devId, keyId, status: 'active' };
    },

    getAnalytics: async (orgId) => {
      const attRows = (
        await pool.query(
          'SELECT passed_server, competency_breakdown FROM assessment_attempts WHERE organization_id = $1',
          [orgId],
        )
      ).rows;
      const passCount = attRows.filter((a) => a.passed_server === true).length;
      const failCount = attRows.length - passCount;

      const byModule = (
        await pool.query(
          `SELECT tm.code AS "moduleCode",
                  tm.default_title AS "moduleTitle",
                  COUNT(*) FILTER (WHERE tp.status IN ('module_completed','certified'))::int AS completed,
                  COUNT(*) FILTER (WHERE tp.status = 'in_progress')::int AS "inProgress",
                  ROUND(AVG(aa.server_score_pct), 1)::float AS "avgScorePct"
           FROM training_modules tm
           LEFT JOIN training_progress tp ON tp.module_id = tm.id AND tp.organization_id = $1
           LEFT JOIN assessment_attempts aa ON aa.module_id = tm.id AND aa.organization_id = $1
           GROUP BY tm.id, tm.code, tm.default_title, tm.module_number
           ORDER BY tm.module_number ASC`,
          [orgId],
        )
      ).rows;

      const compTotals = {
        hazard_recognition: { sum: 0, count: 0 },
        ppe_selection: { sum: 0, count: 0 },
        procedure_sequencing: { sum: 0, count: 0 },
      };
      for (const row of attRows) {
        const cb = row.competency_breakdown || {};
        for (const key of Object.keys(compTotals)) {
          if (typeof cb[key] === 'number') {
            compTotals[key].sum += cb[key];
            compTotals[key].count += 1;
          }
        }
      }
      const competencyGaps = Object.entries(compTotals)
        .filter(([, v]) => v.count > 0)
        .map(([competency, v]) => ({
          competency,
          accuracyPct: Math.round((v.sum / v.count) * 10) / 10,
        }));

      const expRow = (
        await pool.query(
          `SELECT
             COUNT(*) FILTER (WHERE expires_at <= NOW() + INTERVAL '30 days')::int AS d30,
             COUNT(*) FILTER (WHERE expires_at > NOW() + INTERVAL '30 days' AND expires_at <= NOW() + INTERVAL '90 days')::int AS d90,
             COUNT(*) FILTER (WHERE expires_at > NOW() + INTERVAL '90 days')::int AS d90plus
           FROM certificates
           WHERE organization_id = $1 AND status = 'active'`,
          [orgId],
        )
      ).rows[0];

      const certificateExpiryBuckets =
        expRow.d30 + expRow.d90 + expRow.d90plus > 0
          ? [
              { bucket: '≤ 30 days', count: expRow.d30 },
              { bucket: '31–90 days', count: expRow.d90 },
              { bucket: '> 90 days', count: expRow.d90plus },
            ]
          : [];

      return {
        completionRatePct: null,
        passCount,
        failCount,
        byModule,
        competencyGaps,
        certificateExpiryBuckets,
      };
    },

    listAuditLogs: async (orgId, actionFilter) => {
      const { rows } = await pool.query(
        'SELECT * FROM audit_logs WHERE organization_id = $1 OR organization_id IS NULL ORDER BY created_at DESC LIMIT 100',
        [orgId],
      );
      let filtered = rows;
      if (actionFilter) filtered = filtered.filter((r) => r.action.toLowerCase().includes(actionFilter));
      return filtered.map((r) => ({
        id: r.id,
        actorType: r.actor_type,
        actorLabel: r.actor_user_id ?? r.actor_device_id ?? 'system',
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id,
        createdAt: r.created_at,
        metadata: r.metadata ?? {},
      }));
    },
  };
}
