import { createHash, randomUUID } from 'node:crypto';
import http from 'node:http';
import { z } from 'zod';
import { hasPermission, signJwt, verifyJwt, verifyPassword } from '../authentication/auth.mjs';
import { createLocalDatabase, writeAuditLog } from '../database/localStore.mjs';
import { processSyncPush } from '../synchronization/syncService.mjs';

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

const WorkerSchema = z.object({
  workerCode: z.string().min(1).max(64),
  fullName: z.string().min(1).max(160),
  department: z.string().max(100).optional(),
  siteLocation: z.string().max(120).optional(),
  jobRole: z.string().max(100).optional(),
  preferredLocale: z.enum(['en', 'hi', 'sat']).default('en'),
  employmentStatus: z.enum(['active', 'inactive', 'suspended', 'archived']).default('active'),
});

const RevokeSchema = z.object({
  reasonCode: z.enum([
    'assessment_invalidated',
    'score_mismatch',
    'compromised_device_key',
    'duplicate_issuance',
    'worker_retraining_required',
    'administrative_error',
    'other',
  ]),
  reasonDetails: z.string().max(1000).optional(),
});

const DeviceRegisterSchema = z.object({
  deviceCode: z.string().min(2).max(80),
  deviceLabel: z.string().max(120).optional(),
  osVersion: z.string().max(40).optional(),
  arcoreSupported: z.boolean().optional(),
  algorithm: z.enum(['ES256', 'Ed25519']),
  publicKeySpkiB64: z.string().min(16),
});

const SyncPushSchema = z.object({
  deviceCode: z.string().min(1),
  events: z
    .array(
      z.object({
        idempotencyKey: z.string().uuid(),
        eventType: z.enum(['worker_upserted', 'progress_updated', 'attempt_submitted', 'certificate_issued']),
        entityType: z.string().min(1),
        entityId: z.string().uuid(),
        clientCreatedAt: z.string().min(1),
        payload: z.record(z.unknown()),
      }),
    )
    .min(1)
    .max(100),
});

function sendJson(res, status, data, origin) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  });
  if (status === 204) {
    res.end();
    return;
  }
  res.end(JSON.stringify(data));
}

function sendError(res, status, code, message, origin, details = undefined) {
  sendJson(
    res,
    status,
    {
      error: {
        code,
        message,
        details,
        requestId: `req_${randomUUID().slice(0, 12)}`,
      },
    },
    origin,
  );
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw new Error('BODY_TOO_LARGE');
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function createApiServer({
  db = createLocalDatabase(),
  jwtSecret = process.env.AUTH_COOKIE_SECRET || 'dev-only-secret-change-in-prod-min-32-bytes',
  corsOrigin = process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173',
} = {}) {
  const server = http.createServer(async (req, res) => {
    const reqOrigin = req.headers.origin && corsOrigin.split(',').includes(req.headers.origin)
      ? req.headers.origin
      : corsOrigin.split(',')[0];

    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {}, reqOrigin);
      return;
    }

    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname.replace(/^\/api\/v1/, '') || '/';

    try {
      // Public health
      if (req.method === 'GET' && pathname === '/health') {
        sendJson(res, 200, { status: 'ok', database: 'connected', timestamp: new Date().toISOString() }, reqOrigin);
        return;
      }

      // Public trusted public keys (NO private keys)
      if (req.method === 'GET' && pathname === '/keys/trusted') {
        const keys = db
          .prepare("SELECT key_id, key_scope, algorithm, public_key_spki_b64, key_fingerprint, status, valid_from, valid_until FROM trusted_public_keys WHERE status = 'active'")
          .all();
        sendJson(res, 200, { items: keys }, reqOrigin);
        return;
      }

      // Public certificate verify
      const verifyMatch = pathname.match(/^\/certificates\/([^/]+)\/verify$/);
      if (req.method === 'GET' && verifyMatch) {
        const code = decodeURIComponent(verifyMatch[1]);
        const cert = db.prepare('SELECT * FROM certificates WHERE certificate_code = ? LIMIT 1').get(code);
        if (!cert) {
          sendError(res, 404, 'CERTIFICATE_NOT_FOUND', 'Certificate code not found.', reqOrigin);
          return;
        }
        const rev = db.prepare('SELECT reason_code, revoked_at FROM revoked_certificates WHERE certificate_id = ? LIMIT 1').get(cert.id);
        const isExpired = Date.parse(cert.expires_at) <= Date.now();
        const effectiveStatus = rev ? 'revoked' : isExpired ? 'expired' : cert.status;

        sendJson(res, 200, {
          certificateCode: cert.certificate_code,
          status: effectiveStatus,
          workerCode: cert.worker_code_snapshot,
          workerName: cert.worker_name_snapshot,
          moduleCode: cert.module_code,
          moduleTitle: cert.module_title_snapshot,
          assessmentScorePct: cert.assessment_score_pct,
          issuedAt: cert.issued_at,
          expiresAt: cert.expires_at,
          revocation: rev ?? null,
        }, reqOrigin);
        return;
      }

      // Auth Login
      if (req.method === 'POST' && pathname === '/auth/login') {
        const body = LoginSchema.parse(await readBody(req));
        const user = db.prepare('SELECT * FROM users WHERE email = ? AND is_active = 1 LIMIT 1').get(body.email.toLowerCase());
        if (!user || !verifyPassword(body.password, user.password_hash)) {
          writeAuditLog(db, {
            actorType: 'system',
            action: 'auth.login_failed',
            targetType: 'user',
            targetId: body.email,
          });
          sendError(res, 401, 'INVALID_CREDENTIALS', 'Invalid email or password.', reqOrigin);
          return;
        }

        const accessToken = signJwt(
          { sub: user.id, email: user.email, roleCode: user.role_code, organizationId: user.organization_id },
          jwtSecret,
          900,
        );
        sendJson(res, 200, {
          accessToken,
          expiresIn: 900,
          user: {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            roleCode: user.role_code,
            organizationId: user.organization_id,
          },
        }, reqOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/auth/logout') {
        sendJson(res, 204, {}, reqOrigin);
        return;
      }

      // Device Sync Push / Pull (authenticated via active registered deviceCode)
      if (req.method === 'POST' && pathname === '/sync/push') {
        const parsed = SyncPushSchema.parse(await readBody(req));
        const device = db
          .prepare("SELECT * FROM signing_devices WHERE device_code = ? AND status = 'active' LIMIT 1")
          .get(parsed.deviceCode);
        if (!device) {
          sendError(res, 401, 'DEVICE_NOT_ACTIVE', 'Signing device is not registered or active.', reqOrigin);
          return;
        }
        const syncRes = await processSyncPush({ db, device, events: parsed.events });
        sendJson(res, 200, syncRes, reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/sync/pull') {
        const keys = db
          .prepare("SELECT key_id, key_scope, algorithm, public_key_spki_b64, status, valid_from, valid_until FROM trusted_public_keys WHERE status = 'active'")
          .all();
        const revocations = db.prepare('SELECT certificate_code, reason_code, revoked_at FROM revoked_certificates').all();
        const modules = db.prepare('SELECT code, module_number, default_title, passing_score_pct, cert_validity_days, status FROM training_modules').all();
        sendJson(res, 200, { serverTime: new Date().toISOString(), modules, trustedKeys: keys, revokedCertificates: revocations }, reqOrigin);
        return;
      }

      // All remaining endpoints require valid Bearer JWT
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
      const claims = verifyJwt(token, jwtSecret);
      if (!claims) {
        sendError(res, 401, 'UNAUTHORIZED', 'Valid authentication token required.', reqOrigin);
        return;
      }

      const orgId = claims.organizationId;

      if (req.method === 'GET' && pathname === '/dashboard/overview') {
        if (!hasPermission(claims.roleCode, 'analytics:read')) {
          sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
          return;
        }

        const totalWorkers = db.prepare('SELECT COUNT(*) AS c FROM workers WHERE organization_id = ?').get(orgId).c;
        const activeWorkers = db.prepare("SELECT COUNT(*) AS c FROM workers WHERE organization_id = ? AND employment_status = 'active'").get(orgId).c;
        const completedTrainings = db.prepare("SELECT COUNT(*) AS c FROM training_progress WHERE organization_id = ? AND status IN ('module_completed', 'certified')").get(orgId).c;
        const pendingTrainings = db.prepare("SELECT COUNT(*) AS c FROM training_progress WHERE organization_id = ? AND status = 'in_progress'").get(orgId).c;

        const attemptTotals = db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN passed_server = 1 THEN 1 ELSE 0 END) AS passes FROM assessment_attempts WHERE organization_id = ?').get(orgId);
        const passRatePct = attemptTotals.total > 0 ? Math.round((attemptTotals.passes / attemptTotals.total) * 1000) / 10 : null;

        const soonIso = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
        const expiringCertificates = db.prepare("SELECT COUNT(*) AS c FROM certificates WHERE organization_id = ? AND status = 'active' AND expires_at <= ?").get(orgId, soonIso).c;
        const revokedCertificates = db.prepare("SELECT COUNT(*) AS c FROM certificates WHERE organization_id = ? AND status = 'revoked'").get(orgId).c;

        sendJson(res, 200, {
          totalWorkers,
          activeWorkers,
          completedTrainings,
          pendingTrainings,
          passRatePct,
          expiringCertificates,
          revokedCertificates,
          monthlyTrend: [],
        }, reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/workers') {
        if (!hasPermission(claims.roleCode, 'workers:read')) {
          sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
          return;
        }
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const status = url.searchParams.get('status') || '';
        const dept = (url.searchParams.get('department') || '').trim().toLowerCase();

        let rows = db.prepare('SELECT * FROM workers WHERE organization_id = ? ORDER BY created_at DESC').all(orgId);
        if (q) rows = rows.filter((r) => r.worker_code.toLowerCase().includes(q) || r.full_name.toLowerCase().includes(q));
        if (status) rows = rows.filter((r) => r.employment_status === status);
        if (dept) rows = rows.filter((r) => (r.department || '').toLowerCase().includes(dept));

        const items = rows.map((w) => ({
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

        sendJson(res, 200, { items, total: items.length, page: 1, pageSize: 25 }, reqOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/workers') {
        if (!hasPermission(claims.roleCode, 'workers:write')) {
          sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
          return;
        }
        const body = WorkerSchema.parse(await readBody(req));
        const dup = db.prepare('SELECT id FROM workers WHERE organization_id = ? AND worker_code = ?').get(orgId, body.workerCode);
        if (dup) {
          sendError(res, 409, 'DUPLICATE_WORKER_CODE', 'Worker code already exists in this organization.', reqOrigin);
          return;
        }
        const id = randomUUID();
        const now = new Date().toISOString();
        db.prepare(`
          INSERT INTO workers (id, organization_id, worker_code, full_name, department, site_location, job_role, preferred_locale, employment_status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, orgId, body.workerCode, body.fullName, body.department ?? null, body.siteLocation ?? null, body.jobRole ?? null, body.preferredLocale, body.employmentStatus, now, now);

        writeAuditLog(db, {
          organizationId: orgId,
          actorUserId: claims.sub,
          actorType: 'user',
          action: 'worker.created',
          targetType: 'worker',
          targetId: id,
          metadata: { workerCode: body.workerCode },
        });
        sendJson(res, 201, { id, ...body, completedModulesCount: 0, pendingAssessmentsCount: 0, lastActivityAt: now }, reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/certificates') {
        if (!hasPermission(claims.roleCode, 'certificates:read')) {
          sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
          return;
        }
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const status = url.searchParams.get('status') || '';
        let rows = db.prepare('SELECT * FROM certificates WHERE organization_id = ? ORDER BY issued_at DESC').all(orgId);
        if (q) rows = rows.filter((c) => c.certificate_code.toLowerCase().includes(q) || c.worker_code_snapshot.toLowerCase().includes(q) || c.worker_name_snapshot.toLowerCase().includes(q));
        if (status) rows = rows.filter((c) => c.status === status);

        const items = rows.map((c) => ({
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
        sendJson(res, 200, { items, total: items.length, page: 1, pageSize: 25 }, reqOrigin);
        return;
      }

      const revokeMatch = pathname.match(/^\/certificates\/([^/]+)\/revoke$/);
      if (req.method === 'POST' && revokeMatch) {
        if (!hasPermission(claims.roleCode, 'certificates:revoke')) {
          sendError(res, 403, 'FORBIDDEN', 'Role lacks certificates:revoke permission.', reqOrigin);
          return;
        }
        const certId = revokeMatch[1];
        const body = RevokeSchema.parse(await readBody(req));
        const cert = db.prepare('SELECT * FROM certificates WHERE id = ? AND organization_id = ? LIMIT 1').get(certId, orgId);
        if (!cert) {
          sendError(res, 404, 'CERTIFICATE_NOT_FOUND', 'Certificate not found.', reqOrigin);
          return;
        }
        if (cert.status === 'revoked') {
          sendError(res, 409, 'CERTIFICATE_ALREADY_REVOKED', 'Certificate is already revoked.', reqOrigin);
          return;
        }

        const now = new Date().toISOString();
        db.prepare("UPDATE certificates SET status = 'revoked' WHERE id = ?").run(certId);
        db.prepare(`
          INSERT INTO revoked_certificates (id, certificate_id, certificate_code, reason_code, reason_details, revoked_by, revoked_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(randomUUID(), certId, cert.certificate_code, body.reasonCode, body.reasonDetails ?? null, claims.sub, now);

        writeAuditLog(db, {
          organizationId: orgId,
          actorUserId: claims.sub,
          actorType: 'user',
          action: 'cert.revoked',
          targetType: 'certificate',
          targetId: certId,
          metadata: { certificateCode: cert.certificate_code, reasonCode: body.reasonCode },
        });
        sendJson(res, 200, { status: 'revoked' }, reqOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/devices/register') {
        if (!hasPermission(claims.roleCode, 'devices:manage')) {
          sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
          return;
        }
        const body = DeviceRegisterSchema.parse(await readBody(req));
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

        sendJson(res, 201, { deviceId: devId, keyId, status: 'active' }, reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/training/analytics') {
        if (!hasPermission(claims.roleCode, 'analytics:read')) {
          sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
          return;
        }
        const attempts = db.prepare('SELECT passed_server, competency_breakdown FROM assessment_attempts WHERE organization_id = ?').all(orgId);
        const passCount = attempts.filter((a) => a.passed_server === 1).length;
        const failCount = attempts.length - passCount;

        sendJson(res, 200, {
          completionRatePct: null,
          passCount,
          failCount,
          byModule: [],
          competencyGaps: [],
          certificateExpiryBuckets: [],
        }, reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/audit-logs') {
        if (!hasPermission(claims.roleCode, 'audit:read')) {
          sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
          return;
        }
        const actionFilter = (url.searchParams.get('action') || '').trim().toLowerCase();
        let rows = db.prepare('SELECT * FROM audit_logs WHERE organization_id = ? OR organization_id IS NULL ORDER BY created_at DESC LIMIT 100').all(orgId);
        if (actionFilter) rows = rows.filter((r) => r.action.toLowerCase().includes(actionFilter));

        const items = rows.map((r) => ({
          id: r.id,
          actorType: r.actor_type,
          actorLabel: r.actor_user_id ?? r.actor_device_id ?? 'system',
          action: r.action,
          targetType: r.target_type,
          targetId: r.target_id,
          createdAt: r.created_at,
          metadata: JSON.parse(r.metadata || '{}'),
        }));
        sendJson(res, 200, { items, total: items.length, page: 1, pageSize: 25 }, reqOrigin);
        return;
      }

      sendError(res, 404, 'NOT_FOUND', `Route ${req.method} ${pathname} not found.`, reqOrigin);
    } catch (err) {
      if (err instanceof z.ZodError) {
        sendError(res, 400, 'VALIDATION_ERROR', 'Invalid request payload.', reqOrigin, err.flatten());
        return;
      }
      sendError(res, 500, 'INTERNAL_ERROR', err?.message || 'Unexpected server error.', reqOrigin);
    }
  });

  return { server, db };
}

const isMain = process.argv[1] && import.meta.url === new URL(`file:///${process.argv[1].replace(/\\/g, '/')}`).href;
if (isMain) {
  const port = Number(process.env.API_PORT || 4000);
  const { server } = createApiServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`SAFETYVERSE API listening on http://127.0.0.1:${port}/api/v1`);
  });
}
