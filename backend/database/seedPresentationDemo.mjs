/**
 * SAFETYVERSE — Local Presentation Dataset Script
 * Populates a running local PostgreSQL-backed API (http://127.0.0.1:4000/api/v1)
 * with realistic workers, training progress, passing/failing assessment attempts,
 * and ES256-signed QR certificates (including 1 expiring soon & 1 revoked) so every
 * dashboard KPI and chart displays genuine database records for presentations.
 */

import { randomUUID } from 'node:crypto';
import { generateSigningKeyPair, signCertificatePayload } from '../certification/sv1Crypto.mjs';

const BASE = process.env.API_BASE_URL || 'http://127.0.0.1:4000/api/v1';

const FIRE_PASS = [
  { questionCode: 'FS_Q1_HAZARD_IMG', optionId: 'opt_blocked_exit' },
  { questionCode: 'FS_Q2_PPE_SELECT', optionIds: ['ppe_helmet', 'ppe_shoes', 'ppe_high_vis'] },
  { questionCode: 'FS_Q3_EXTINGUISHER_MCQ', optionId: 'ext_water' },
  { questionCode: 'FS_Q4_SCENARIO_SPREADING', optionId: 'act_evacuate' },
  { questionCode: 'FS_Q5_ORDER_EVAC', orderedIds: ['step_alarm', 'step_report', 'step_exit', 'step_assembly'] },
  { questionCode: 'FS_Q6_TF_LIFT', optionId: 'false' },
];

const FIRE_PARTIAL_FAIL = [
  { questionCode: 'FS_Q1_HAZARD_IMG', optionId: 'opt_blocked_exit' },
  { questionCode: 'FS_Q2_PPE_SELECT', optionIds: ['ppe_dust_mask'] },
  { questionCode: 'FS_Q3_EXTINGUISHER_MCQ', optionId: 'ext_water' },
  { questionCode: 'FS_Q4_SCENARIO_SPREADING', optionId: 'act_approach' },
  { questionCode: 'FS_Q5_ORDER_EVAC', orderedIds: ['step_exit', 'step_alarm', 'step_report', 'step_assembly'] },
  { questionCode: 'FS_Q6_TF_LIFT', optionId: 'true' },
];

const GAS_PASS = [
  { questionCode: 'GC_Q1_HAZARD_ODORLESS', optionId: 'false' },
  { questionCode: 'GC_Q2_DETECTOR_READING', optionId: 'gd_unsafe' },
  { questionCode: 'GC_Q3_PPE_SELECT', optionIds: ['ppe_4gas', 'ppe_scba', 'ppe_harness'] },
  { questionCode: 'GC_Q4_RESCUE_SCENARIO', optionId: 'res_call_trained' },
  { questionCode: 'GC_Q5_PERMIT_ORDER', orderedIds: ['gc_loto', 'gc_vent', 'gc_test', 'gc_permit'] },
];

const GAS_FAIL = [
  { questionCode: 'GC_Q1_HAZARD_ODORLESS', optionId: 'false' },
  { questionCode: 'GC_Q2_DETECTOR_READING', optionId: 'gd_unsafe' },
  { questionCode: 'GC_Q3_PPE_SELECT', optionIds: ['ppe_dust_mask'] },
  { questionCode: 'GC_Q4_RESCUE_SCENARIO', optionId: 'res_hold_breath' },
  { questionCode: 'GC_Q5_PERMIT_ORDER', orderedIds: ['gc_permit', 'gc_loto', 'gc_vent', 'gc_test'] },
];

const DEMO_WORKERS = [
  { workerCode: 'W-1002', fullName: 'Ramesh Mahato', department: 'Furnace & Smelting', siteLocation: 'Furnace Bay 1', jobRole: 'Plant Operator', preferredLocale: 'hi', mod: 'FIRE_SAFETY_01', mode: 'ar', pass: true, expDays: 320 },
  { workerCode: 'W-1003', fullName: 'Sunita Hansda', department: 'Chemical & Solvent Storage', siteLocation: 'Chemical Storage Yard', jobRole: 'Maintenance Technician', preferredLocale: 'sat', mod: 'GAS_CONFINED_02', mode: 'ar', pass: true, expDays: 20 },
  { workerCode: 'W-1004', fullName: 'Vikram Singh', department: 'Boiler & Utilities', siteLocation: 'Utility & Boiler House', jobRole: 'Shift Supervisor', preferredLocale: 'hi', mod: 'GAS_CONFINED_02', mode: 'fallback_3d', pass: true, expDays: 60 },
  { workerCode: 'W-1005', fullName: 'Anil Oraon', department: 'Confined Space Maintenance', siteLocation: 'Plant B — Tank Farm', jobRole: 'Confined Space Entrant', preferredLocale: 'sat', mod: 'GAS_CONFINED_02', mode: 'ar', pass: false, expDays: 0 },
  { workerCode: 'W-1006', fullName: 'Deepak Verma', department: 'Electrical & Substation', siteLocation: 'Substation & Switchgear Room', jobRole: 'Electrician', preferredLocale: 'en', mod: 'FIRE_SAFETY_01', mode: 'fallback_3d', pass: true, expDays: 300, revoke: true },
  { workerCode: 'W-1007', fullName: 'Meena Kumari', department: 'Mechanical Maintenance', siteLocation: 'Plant A — Main Bay', jobRole: 'Welder / Fitter', preferredLocale: 'hi', mod: 'FIRE_SAFETY_01', mode: 'ar', pass: false, expDays: 0 },
  { workerCode: 'W-1008', fullName: 'Birsa Murmu', department: 'Material Handling & Logistics', siteLocation: 'Loading Dock & Warehouse', jobRole: 'Material Handler', preferredLocale: 'sat', mod: 'FIRE_SAFETY_01', mode: 'fallback_3d', pass: true, expDays: 250 },
];

const loginRes = await fetch(`${BASE}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'admin@plant.local', password: 'ChangeMe123!' }),
});
if (!loginRes.ok) throw new Error('Login failed: ' + (await loginRes.text()));
const { accessToken } = await loginRes.json();

const kp = await generateSigningKeyPair('ES256');
const devCode = `AND-DEMO-${randomUUID().slice(0, 4).toUpperCase()}`;
const devReg = await (
  await fetch(`${BASE}/devices/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({
      deviceCode: devCode,
      deviceLabel: 'Demo Field Device',
      osVersion: 'Android 13',
      arcoreSupported: true,
      algorithm: 'ES256',
      publicKeySpkiB64: kp.publicKeySpkiB64,
    }),
  })
).json();

const events = [];
const toRevoke = [];

for (let i = 0; i < DEMO_WORKERS.length; i += 1) {
  const w = DEMO_WORKERS[i];
  const workerId = randomUUID();
  const attemptId = randomUUID();
  const certId = randomUUID();
  const nowIso = new Date(Date.now() - i * 86400 * 1000).toISOString().slice(0, 19) + 'Z';

  events.push({
    idempotencyKey: randomUUID(),
    eventType: 'worker_upserted',
    entityType: 'worker',
    entityId: workerId,
    clientCreatedAt: nowIso,
    payload: {
      workerCode: w.workerCode,
      fullName: w.fullName,
      department: w.department,
      siteLocation: w.siteLocation,
      jobRole: w.jobRole,
      preferredLocale: w.preferredLocale,
    },
  });

  events.push({
    idempotencyKey: randomUUID(),
    eventType: 'progress_updated',
    entityType: 'training_progress',
    entityId: randomUUID(),
    clientCreatedAt: nowIso,
    payload: {
      workerId,
      moduleCode: w.mod,
      deliveryMode: w.mode,
      status: w.pass ? 'certified' : 'in_progress',
      completionPct: w.pass ? 100 : 75,
      completedSteps: w.pass ? ['hazards', 'ppe', 'procedure', 'emergency'] : ['hazards', 'ppe'],
    },
  });

  const rawResponses =
    w.mod === 'FIRE_SAFETY_01'
      ? w.pass
        ? FIRE_PASS
        : FIRE_PARTIAL_FAIL
      : w.pass
        ? GAS_PASS
        : GAS_FAIL;

  const clientScorePct = w.pass ? 100 : w.mod === 'FIRE_SAFETY_01' ? 33.33 : 40;

  events.push({
    idempotencyKey: randomUUID(),
    eventType: 'attempt_submitted',
    entityType: 'assessment_attempt',
    entityId: attemptId,
    clientCreatedAt: nowIso,
    payload: {
      workerId,
      moduleCode: w.mod,
      attemptNumber: 1,
      localeUsed: w.preferredLocale,
      clientScorePct,
      passedClient: w.pass,
      moduleCompleted: w.pass,
      rawResponses,
    },
  });

  if (w.pass) {
    const certCode = `SV-2026-${randomUUID().slice(0, 6).toUpperCase()}`;
    const expIso = new Date(Date.now() + w.expDays * 86400 * 1000).toISOString().slice(0, 19) + 'Z';
    const signed = await signCertificatePayload(
      {
        ver: 1,
        alg: 'ES256',
        kid: devReg.keyId,
        cid: certCode,
        wid: w.workerCode,
        wnm: w.fullName,
        org: 'ORG01',
        iss: devCode,
        mod: w.mod,
        scr: 100,
        loc: w.preferredLocale,
        iat: nowIso,
        exp: expIso,
        ori: 'offline_device',
      },
      kp.privateKey,
    );

    events.push({
      idempotencyKey: randomUUID(),
      eventType: 'certificate_issued',
      entityType: 'certificate',
      entityId: certId,
      clientCreatedAt: nowIso,
      payload: { workerId, attemptId, envelope: signed.envelope },
    });

    if (w.revoke) toRevoke.push({ certId, certCode });
  }
}

const syncRes = await (
  await fetch(`${BASE}/sync/push`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceCode: devCode, events }),
  })
).json();

const accepted = syncRes.results.filter((r) => r.status === 'accepted').length;
console.log(`[OK] Synced ${accepted}/${syncRes.results.length} presentation records into PostgreSQL.`);

for (const item of toRevoke) {
  await fetch(`${BASE}/certificates/${item.certId}/revoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ reasonCode: 'worker_retraining_required', reasonDetails: 'Scheduled annual refresher' }),
  });
  console.log(`[OK] Revoked demo certificate ${item.certCode} for presentation showcase.`);
}
