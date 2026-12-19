import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreAssessmentAttempt } from '../assessments/engine.mjs';
import { sha256Hex, verifyCertificateOffline } from '../certification/sv1Crypto.mjs';
import { writeAuditLog } from '../database/localStore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUESTION_BANKS = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../assessments/question_banks.json'), 'utf8'),
);

const STATUS_RANK = {
  not_started: 1,
  in_progress: 2,
  module_completed: 3,
  certified: 4,
};

export async function processSyncPush({ db, device, events }) {
  const results = [];
  const now = new Date().toISOString();

  for (const evt of events) {
    // 1. Idempotency check
    const existingSync = db
      .prepare('SELECT processing_status FROM sync_events WHERE signing_device_id = ? AND idempotency_key = ? LIMIT 1')
      .get(device.id, evt.idempotencyKey);

    if (existingSync) {
      results.push({ idempotencyKey: evt.idempotencyKey, status: 'duplicate' });
      continue;
    }

    try {
      let outcome = { idempotencyKey: evt.idempotencyKey, status: 'accepted' };

      if (evt.eventType === 'worker_upserted') {
        const p = evt.payload;
        const existingWorker = db
          .prepare('SELECT id FROM workers WHERE organization_id = ? AND worker_code = ? LIMIT 1')
          .get(device.organization_id, p.workerCode);

        const workerId = existingWorker?.id ?? evt.entityId;
        if (existingWorker) {
          db.prepare(`
            UPDATE workers SET full_name = ?, department = ?, site_location = ?, job_role = ?,
              preferred_locale = ?, client_updated_at = ?, updated_at = ?
            WHERE id = ?
          `).run(
            p.fullName,
            p.department ?? null,
            p.siteLocation ?? null,
            p.jobRole ?? null,
            p.preferredLocale ?? 'en',
            evt.clientCreatedAt,
            now,
            workerId,
          );
        } else {
          db.prepare(`
            INSERT INTO workers (id, organization_id, worker_code, full_name, department, site_location, job_role, preferred_locale, employment_status, client_updated_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
          `).run(
            workerId,
            device.organization_id,
            p.workerCode,
            p.fullName,
            p.department ?? null,
            p.siteLocation ?? null,
            p.jobRole ?? null,
            p.preferredLocale ?? 'en',
            evt.clientCreatedAt,
            now,
            now,
          );
        }
      } else if (evt.eventType === 'progress_updated') {
        const p = evt.payload;
        const existing = db
          .prepare('SELECT id, status, completion_pct, completed_steps FROM training_progress WHERE worker_id = ? AND module_code = ? LIMIT 1')
          .get(p.workerId, p.moduleCode);

        const incomingRank = STATUS_RANK[p.status] ?? 1;
        const existingRank = existing ? (STATUS_RANK[existing.status] ?? 1) : 0;
        const finalStatus = incomingRank >= existingRank ? p.status : existing.status;
        const finalPct = Math.max(existing?.completion_pct ?? 0, Number(p.completionPct ?? 0));

        const existingSteps = existing ? JSON.parse(existing.completed_steps) : [];
        const incomingSteps = Array.isArray(p.completedSteps) ? p.completedSteps : [];
        const mergedSteps = Array.from(new Set([...existingSteps, ...incomingSteps]));

        if (existing) {
          db.prepare(`
            UPDATE training_progress SET status = ?, completion_pct = ?, completed_steps = ?,
              delivery_mode = ?, client_updated_at = ?, updated_at = ?
            WHERE id = ?
          `).run(finalStatus, finalPct, JSON.stringify(mergedSteps), p.deliveryMode ?? 'fallback_3d', evt.clientCreatedAt, now, existing.id);
          if (incomingRank < existingRank) {
            outcome = { idempotencyKey: evt.idempotencyKey, status: 'conflict_resolved' };
          }
        } else {
          db.prepare(`
            INSERT INTO training_progress (id, worker_id, organization_id, module_code, delivery_mode, status, completion_pct, completed_steps, client_updated_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(evt.entityId, p.workerId, device.organization_id, p.moduleCode, p.deliveryMode ?? 'fallback_3d', finalStatus, finalPct, JSON.stringify(mergedSteps), evt.clientCreatedAt, now);
        }
      } else if (evt.eventType === 'attempt_submitted') {
        const p = evt.payload;
        const bank = QUESTION_BANKS.modules[p.moduleCode];
        if (!bank) {
          throw { code: 'UNKNOWN_MODULE', message: `Unknown moduleCode: ${p.moduleCode}` };
        }

        // Authoritative server-side score re-validation (never trust client score blindly)
        const serverEval = scoreAssessmentAttempt({
          moduleBank: bank,
          responses: p.rawResponses,
          locale: p.localeUsed ?? 'en',
          moduleCompleted: Boolean(p.moduleCompleted ?? true),
        });

        const clientScore = Number(p.clientScorePct ?? 0);
        const mismatch = Math.abs(clientScore - serverEval.scorePct) > 0.01 || Boolean(p.passedClient) !== serverEval.passed;
        const validationStatus = mismatch ? 'score_mismatch' : 'verified';

        db.prepare(`
          INSERT INTO assessment_attempts (
            id, worker_id, organization_id, module_code, signing_device_id, attempt_number,
            shuffle_seed, locale_used, raw_responses, client_score_pct, server_score_pct,
            correct_count, incorrect_count, competency_breakdown, passed_client, passed_server,
            validation_status, started_at, completed_at, duration_seconds, synced_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          evt.entityId,
          p.workerId,
          device.organization_id,
          p.moduleCode,
          device.id,
          p.attemptNumber ?? 1,
          p.shuffleSeed ?? 'seed',
          p.localeUsed ?? 'en',
          JSON.stringify(p.rawResponses ?? []),
          clientScore,
          serverEval.scorePct,
          serverEval.correctCount,
          serverEval.incorrectCount,
          JSON.stringify(serverEval.competencyBreakdown),
          p.passedClient ? 1 : 0,
          serverEval.passed ? 1 : 0,
          validationStatus,
          p.startedAt ?? evt.clientCreatedAt,
          p.completedAt ?? now,
          p.durationSeconds ?? 0,
          now,
        );

        if (mismatch) {
          writeAuditLog(db, {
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
          serverValidation: {
            serverScorePct: serverEval.scorePct,
            passedServer: serverEval.passed,
            validationStatus,
          },
        };
      } else if (evt.eventType === 'certificate_issued') {
        const p = evt.payload;
        const attempt = db
          .prepare('SELECT id, passed_server, validation_status, server_score_pct FROM assessment_attempts WHERE id = ? LIMIT 1')
          .get(p.attemptId);

        if (!attempt || attempt.passed_server !== 1) {
          throw { code: 'ATTEMPT_NOT_PASSED', message: 'Cannot confirm certificate without a server-verified passing attempt.' };
        }

        // Verify cryptographic signature against trusted_public_keys
        const keysRows = db.prepare('SELECT key_id, algorithm, public_key_spki_b64, status FROM trusted_public_keys').all();
        const trustedMap = new Map(
          keysRows.map((k) => [
            k.key_id,
            { algorithm: k.algorithm, publicKeySpkiB64: k.public_key_spki_b64, status: k.status },
          ]),
        );

        const verifyRes = await verifyCertificateOffline({
          envelope: p.envelope,
          trustedKeysByKid: trustedMap,
          now: new Date(),
        });

        if (!verifyRes.valid) {
          throw { code: `CERT_${verifyRes.status}`, message: `Certificate signature verification failed (${verifyRes.status}).` };
        }

        const payload = verifyRes.payload;
        const payloadBytes = Buffer.from(JSON.stringify(payload), 'utf8');
        const payloadSha = sha256Hex(payloadBytes);
        const [, , sigB64Url] = p.envelope.split('.');
        const modRow = db.prepare('SELECT default_title FROM training_modules WHERE code = ?').get(payload.mod);
        const orgRow = db.prepare('SELECT name FROM organizations WHERE id = ?').get(device.organization_id);

        db.prepare(`
          INSERT INTO certificates (
            id, certificate_code, organization_id, worker_id, module_code, attempt_id,
            signing_device_id, trusted_key_id, issuer_identity, worker_name_snapshot,
            worker_code_snapshot, org_name_snapshot, module_title_snapshot,
            assessment_score_pct, locale_issued, issued_at, expires_at,
            signature_algorithm, signed_payload_canonical, signature_b64url,
            payload_sha256, issuance_origin, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          evt.entityId,
          payload.cid,
          device.organization_id,
          p.workerId,
          payload.mod,
          p.attemptId,
          device.id,
          payload.kid,
          payload.iss,
          payload.wnm,
          payload.wid,
          orgRow?.name ?? payload.org,
          modRow?.default_title ?? payload.mod,
          attempt.server_score_pct,
          payload.loc,
          payload.iat,
          payload.exp,
          payload.alg,
          JSON.stringify(payload),
          sigB64Url,
          payloadSha,
          payload.ori,
          attempt.validation_status === 'verified' ? 'active' : 'pending_verification',
          now,
        );
      }

      db.prepare(`
        INSERT INTO sync_events (id, organization_id, signing_device_id, idempotency_key, event_type, entity_type, entity_id, payload, client_created_at, processing_status, processed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        randomUUID(),
        device.organization_id,
        device.id,
        evt.idempotencyKey,
        evt.eventType,
        evt.entityType,
        evt.entityId,
        JSON.stringify(evt.payload),
        evt.clientCreatedAt,
        outcome.status,
        now,
      );

      results.push(outcome);
    } catch (err) {
      const code = err?.code ?? 'SYNC_EVENT_REJECTED';
      const msg = err?.message ?? 'Sync event failed validation.';
      db.prepare(`
        INSERT INTO sync_events (id, organization_id, signing_device_id, idempotency_key, event_type, entity_type, entity_id, payload, client_created_at, processing_status, error_code, error_message, processed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'rejected', ?, ?, ?)
      `).run(
        randomUUID(),
        device.organization_id,
        device.id,
        evt.idempotencyKey,
        evt.eventType,
        evt.entityType,
        evt.entityId,
        JSON.stringify(evt.payload),
        evt.clientCreatedAt,
        code,
        msg,
        now,
      );
      results.push({ idempotencyKey: evt.idempotencyKey, status: 'rejected', errorCode: code, errorMessage: msg });
    }
  }

  return { serverTime: now, results };
}
