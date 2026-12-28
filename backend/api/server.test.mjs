import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { hashPassword } from '../authentication/auth.mjs';
import { generateSigningKeyPair, signCertificatePayload } from '../certification/sv1Crypto.mjs';
import { createLocalDatabase } from '../database/localStore.mjs';
import { createApiServer } from './server.mjs';

function setupSeededTestServer() {
  const db = createLocalDatabase(':memory:');
  const orgId = randomUUID();
  const adminId = randomUUID();
  const auditorId = randomUUID();
  const now = new Date().toISOString();

  db.prepare('INSERT INTO organizations (id, code, name, created_at) VALUES (?, ?, ?, ?)').run(orgId, 'ORG01', 'SteelWorks Plant 1', now);
  db.prepare('INSERT INTO users (id, organization_id, role_code, email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    adminId, orgId, 'org_admin', 'admin@steelworks.test', 'Plant Safety Admin', hashPassword('AdminPass123!'), now,
  );
  db.prepare('INSERT INTO users (id, organization_id, role_code, email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    auditorId, orgId, 'auditor', 'auditor@steelworks.test', 'External Auditor', hashPassword('AuditPass123!'), now,
  );

  const { server } = createApiServer({ db, jwtSecret: 'test-secret-minimum-32-characters-long!' });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, db, orgId, baseUrl: `http://127.0.0.1:${addr.port}/api/v1` });
    });
  });
}

test('Full E2E API lifecycle: auth/RBAC, zero fake KPIs, idempotent sync, score-mismatch detection, and cert revocation', async () => {
  const { server, db, baseUrl } = await setupSeededTestServer();

  try {
    // 1. Login admin & auditor
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@steelworks.test', password: 'AdminPass123!' }),
    });
    assert.equal(loginRes.status, 200);
    const { accessToken: adminToken } = await loginRes.json();

    const auditLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'auditor@steelworks.test', password: 'AuditPass123!' }),
    });
    const { accessToken: auditorToken } = await auditLoginRes.json();

    // 2. Empty DB overview returns real zeros (zero fake numbers)
    const emptyOverview = await (await fetch(`${baseUrl}/dashboard/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })).json();
    assert.equal(emptyOverview.totalWorkers, 0);
    assert.equal(emptyOverview.passRatePct, null);

    // 3. Register a signing device public key (ES256)
    const kp = await generateSigningKeyPair('ES256');
    const devReg = await (await fetch(`${baseUrl}/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        deviceCode: 'AND-DEV-01',
        deviceLabel: 'Training Tablet 01',
        algorithm: 'ES256',
        publicKeySpkiB64: kp.publicKeySpkiB64,
      }),
    })).json();
    assert.ok(devReg.keyId);

    // Reject malformed or algorithm-mismatched device public keys.
    const invalidDeviceKeyRes = await fetch(`${baseUrl}/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        deviceCode: 'AND-DEV-BAD',
        algorithm: 'ES256',
        publicKeySpkiB64: Buffer.from('not-an-spki-public-key').toString('base64'),
      }),
    });
    assert.equal(invalidDeviceKeyRes.status, 400);
    assert.equal((await invalidDeviceKeyRes.json()).error.code, 'INVALID_DEVICE_PUBLIC_KEY');

    // 4. Sync offline worker + progress + passing attempt + signed certificate
    const workerId = randomUUID();
    const progressId = randomUUID();
    const attemptId = randomUUID();
    const certId = randomUUID();
    const certCode = 'SV-2026-990001';

    const passingResponses = [
      { questionCode: 'FS_Q1_HAZARD_IMG', optionId: 'opt_blocked_exit' },
      { questionCode: 'FS_Q2_PPE_SELECT', optionIds: ['ppe_helmet', 'ppe_shoes', 'ppe_high_vis'] },
      { questionCode: 'FS_Q3_EXTINGUISHER_MCQ', optionId: 'ext_water' },
      { questionCode: 'FS_Q4_SCENARIO_SPREADING', optionId: 'act_evacuate' },
      { questionCode: 'FS_Q5_ORDER_EVAC', orderedIds: ['step_alarm', 'step_report', 'step_exit', 'step_assembly'] },
      { questionCode: 'FS_Q6_TF_LIFT', optionId: 'false' },
    ];

    const signed = await signCertificatePayload(
      {
        ver: 1,
        alg: 'ES256',
        kid: devReg.keyId,
        cid: certCode,
        wid: 'W-501',
        wnm: 'Sunita Hansda',
        org: 'ORG01',
        iss: 'AND-DEV-01',
        mod: 'FIRE_SAFETY_01',
        scr: 100,
        loc: 'sat',
        iat: '2026-12-19T04:00:00Z',
        exp: '2027-12-19T04:00:00Z',
        ori: 'offline_device',
      },
      kp.privateKey,
    );

    const syncBatch = {
      deviceCode: 'AND-DEV-01',
      events: [
        {
          idempotencyKey: randomUUID(),
          eventType: 'worker_upserted',
          entityType: 'worker',
          entityId: workerId,
          clientCreatedAt: '2026-12-19T04:00:00Z',
          payload: { workerCode: 'W-501', fullName: 'Sunita Hansda', preferredLocale: 'sat' },
        },
        {
          idempotencyKey: randomUUID(),
          eventType: 'progress_updated',
          entityType: 'training_progress',
          entityId: progressId,
          clientCreatedAt: '2026-12-19T04:02:00Z',
          payload: { workerId, moduleCode: 'FIRE_SAFETY_01', status: 'module_completed', completionPct: 100, completedSteps: ['hazards', 'evacuation'] },
        },
        {
          idempotencyKey: randomUUID(),
          eventType: 'attempt_submitted',
          entityType: 'assessment_attempt',
          entityId: attemptId,
          clientCreatedAt: '2026-12-19T04:05:00Z',
          payload: { workerId, moduleCode: 'FIRE_SAFETY_01', attemptNumber: 1, rawResponses: passingResponses, clientScorePct: 100, passedClient: true, moduleCompleted: true },
        },
        {
          idempotencyKey: randomUUID(),
          eventType: 'certificate_issued',
          entityType: 'certificate',
          entityId: certId,
          clientCreatedAt: '2026-12-19T04:06:00Z',
          payload: { workerId, attemptId, envelope: signed.envelope },
        },
      ],
    };

    const syncRes1 = await (await fetch(`${baseUrl}/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(syncBatch),
    })).json();
    assert.equal(syncRes1.results.every((r) => r.status === 'accepted'), true);

    // 5. Duplicate sync replay creates zero duplicates
    const syncRes2 = await (await fetch(`${baseUrl}/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(syncBatch),
    })).json();
    assert.equal(syncRes2.results.every((r) => r.status === 'duplicate'), true);

    // 6. Tampered client score is caught by server re-validator
    const tamperedAttemptId = randomUUID();
    const tamperedRes = await (await fetch(`${baseUrl}/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceCode: 'AND-DEV-01',
        events: [
          {
            idempotencyKey: randomUUID(),
            eventType: 'attempt_submitted',
            entityType: 'assessment_attempt',
            entityId: tamperedAttemptId,
            clientCreatedAt: '2026-12-19T04:10:00Z',
            payload: { workerId, moduleCode: 'FIRE_SAFETY_01', attemptNumber: 2, rawResponses: [], clientScorePct: 100, passedClient: true },
          },
        ],
      }),
    })).json();
    assert.equal(tamperedRes.results[0].serverValidation.validationStatus, 'score_mismatch');
    assert.equal(tamperedRes.results[0].serverValidation.serverScorePct, 0);

    // 7. Real dashboard overview now reflects DB rows
    const liveOverview = await (await fetch(`${baseUrl}/dashboard/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })).json();
    assert.equal(liveOverview.totalWorkers, 1);
    assert.equal(liveOverview.completedTrainings, 1);
    assert.equal(liveOverview.passRatePct, 50);

    // 8. RBAC: auditor cannot revoke certificate; org_admin can
    const auditorRevoke = await fetch(`${baseUrl}/certificates/${certId}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auditorToken}` },
      body: JSON.stringify({ reasonCode: 'administrative_error' }),
    });
    assert.equal(auditorRevoke.status, 403);

    const adminRevoke = await fetch(`${baseUrl}/certificates/${certId}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reasonCode: 'worker_retraining_required' }),
    });
    assert.equal(adminRevoke.status, 200);

    // 9. Public verify reflects live revocation immediately
    const verifyRes = await (await fetch(`${baseUrl}/certificates/${certCode}/verify`)).json();
    assert.equal(verifyRes.status, 'revoked');
    assert.equal(verifyRes.revocation.reason_code, 'worker_retraining_required');
  } finally {
    db.close();
    server.close();
  }
});

test('production API startup rejects missing and weak JWT secrets', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    assert.throws(
      () => createApiServer({ jwtSecret: undefined }),
      /AUTH_COOKIE_SECRET must be configured in production/,
    );
    assert.throws(
      () => createApiServer({ jwtSecret: 'too-short-secret' }),
      /at least 32 bytes/,
    );
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});

test('CORS preflight permits the signed-device authentication headers', async () => {
  const { server, db, baseUrl } = await setupSeededTestServer();
  try {
    const response = await fetch(`${baseUrl}/sync/push`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,x-sv-device-code,x-sv-key-id,x-sv-timestamp,x-sv-nonce,x-sv-signature',
      },
    });
    assert.equal(response.status, 204);
    const allowedHeaders = response.headers.get('access-control-allow-headers').toLowerCase();
    for (const header of [
      'x-sv-device-code',
      'x-sv-key-id',
      'x-sv-timestamp',
      'x-sv-nonce',
      'x-sv-signature',
    ]) {
      assert.ok(allowedHeaders.includes(header), `Expected CORS to allow ${header}`);
    }
  } finally {
    db.close();
    server.close();
  }
});
