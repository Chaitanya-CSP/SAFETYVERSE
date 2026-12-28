import { createPublicKey, randomUUID } from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { hasPermission, signJwt, verifyJwt, verifyPassword } from '../authentication/auth.mjs';
import { createLocalDatabase } from '../database/localStore.mjs';
import { createPgRepo } from '../database/pgRepo.mjs';
import { createSqliteRepo } from '../database/sqliteRepo.mjs';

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

function isValidDevicePublicKey(algorithm, publicKeySpkiB64) {
  if (typeof publicKeySpkiB64 !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(publicKeySpkiB64)) {
    return false;
  }

  try {
    const der = Buffer.from(publicKeySpkiB64, 'base64');
    if (der.length === 0 || der.toString('base64') !== publicKeySpkiB64) return false;
    const key = createPublicKey({ key: der, format: 'der', type: 'spki' });
    if (algorithm === 'ES256') {
      return key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1';
    }
    if (algorithm === 'Ed25519') return key.asymmetricKeyType === 'ed25519';
    return false;
  } catch {
    return false;
  }
}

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
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-SV-Device-Code, X-SV-Key-Id, X-SV-Timestamp, X-SV-Nonce, X-SV-Signature',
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

const DEVELOPMENT_JWT_SECRET = 'dev-only-secret-change-in-prod-min-32-bytes';

function resolveJwtSecret(configuredSecret) {
  if (!configuredSecret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_COOKIE_SECRET must be configured in production.');
    }
    return DEVELOPMENT_JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production' &&
      (Buffer.byteLength(configuredSecret, 'utf8') < 32 || configuredSecret === DEVELOPMENT_JWT_SECRET)) {
    throw new Error('AUTH_COOKIE_SECRET must be at least 32 bytes and must not use the development secret in production.');
  }
  return configuredSecret;
}

export function createApiServer({
  db,
  databaseUrl = process.env.DATABASE_URL,
  jwtSecret = process.env.AUTH_COOKIE_SECRET,
  corsOrigin = process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173',
} = {}) {
  jwtSecret = resolveJwtSecret(jwtSecret);
  const repo = db
    ? createSqliteRepo(db)
    : databaseUrl
      ? createPgRepo(databaseUrl)
      : createSqliteRepo(createLocalDatabase());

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
      if (req.method === 'GET' && pathname === '/health') {
        await repo.healthCheck();
        sendJson(res, 200, { status: 'ok', database: 'connected', driver: repo.kind, timestamp: new Date().toISOString() }, reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/keys/trusted') {
        sendJson(res, 200, { items: await repo.getTrustedKeys() }, reqOrigin);
        return;
      }

      const verifyMatch = pathname.match(/^\/certificates\/([^/]+)\/verify$/);
      if (req.method === 'GET' && verifyMatch) {
        const result = await repo.verifyCertificate(decodeURIComponent(verifyMatch[1]));
        if (!result) {
          sendError(res, 404, 'CERTIFICATE_NOT_FOUND', 'Certificate code not found.', reqOrigin);
          return;
        }
        const { cert, rev } = result;
        const isExpired = Date.parse(cert.expires_at) <= Date.now();
        const effectiveStatus = rev ? 'revoked' : isExpired ? 'expired' : cert.status;

        sendJson(res, 200, {
          certificateCode: cert.certificate_code,
          status: effectiveStatus,
          workerCode: cert.worker_code_snapshot,
          workerName: cert.worker_name_snapshot,
          moduleCode: cert.module_code,
          moduleTitle: cert.module_title_snapshot,
          assessmentScorePct: Number(cert.assessment_score_pct),
          issuedAt: cert.issued_at,
          expiresAt: cert.expires_at,
          revocation: rev,
        }, reqOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/auth/login') {
        const body = LoginSchema.parse(await readBody(req));
        const user = await repo.findUserByEmail(body.email);
        if (!user || !verifyPassword(body.password, user.password_hash)) {
          await repo.logAudit({ actorType: 'system', action: 'auth.login_failed', targetType: 'user', targetId: body.email });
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
          user: { id: user.id, email: user.email, fullName: user.full_name, roleCode: user.role_code, organizationId: user.organization_id },
        }, reqOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/auth/logout') {
        sendJson(res, 204, {}, reqOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/sync/push') {
        const parsed = SyncPushSchema.parse(await readBody(req));
        const device = await repo.getActiveDevice(parsed.deviceCode);
        if (!device) {
          sendError(res, 401, 'DEVICE_NOT_ACTIVE', 'Signing device is not registered or active.', reqOrigin);
          return;
        }
        sendJson(res, 200, await repo.syncPush({ device, events: parsed.events }), reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/sync/pull') {
        sendJson(res, 200, await repo.syncPull(), reqOrigin);
        return;
      }

      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
      const claims = verifyJwt(token, jwtSecret);
      if (!claims) {
        sendError(res, 401, 'UNAUTHORIZED', 'Valid authentication token required.', reqOrigin);
        return;
      }
      const orgId = claims.organizationId;

      if (req.method === 'GET' && pathname === '/dashboard/overview') {
        if (!hasPermission(claims.roleCode, 'analytics:read')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        sendJson(res, 200, await repo.getDashboardOverview(orgId), reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/workers') {
        if (!hasPermission(claims.roleCode, 'workers:read')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        const items = await repo.listWorkers(orgId, {
          q: (url.searchParams.get('q') || '').trim().toLowerCase(),
          status: url.searchParams.get('status') || '',
          dept: (url.searchParams.get('department') || '').trim().toLowerCase(),
        });
        sendJson(res, 200, { items, total: items.length, page: 1, pageSize: 25 }, reqOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/workers') {
        if (!hasPermission(claims.roleCode, 'workers:write')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        const body = WorkerSchema.parse(await readBody(req));
        const created = await repo.createWorker(orgId, body);
        if (created.conflict) return sendError(res, 409, 'DUPLICATE_WORKER_CODE', 'Worker code already exists in this organization.', reqOrigin);
        await repo.logAudit({ organizationId: orgId, actorUserId: claims.sub, actorType: 'user', action: 'worker.created', targetType: 'worker', targetId: created.worker.id, metadata: { workerCode: body.workerCode } });
        sendJson(res, 201, created.worker, reqOrigin);
        return;
      }

      const workerDetailMatch = pathname.match(/^\/workers\/([^/]+)$/);
      if (req.method === 'GET' && workerDetailMatch) {
        if (!hasPermission(claims.roleCode, 'workers:read')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        const detail = await repo.getWorkerDetail(orgId, workerDetailMatch[1]);
        if (!detail) return sendError(res, 404, 'WORKER_NOT_FOUND', 'Worker not found.', reqOrigin);
        sendJson(res, 200, detail, reqOrigin);
        return;
      }

      if (req.method === 'PATCH' && workerDetailMatch) {
        if (!hasPermission(claims.roleCode, 'workers:write')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        const body = WorkerSchema.partial().extend({ fullName: z.string().min(1).max(160) }).parse(await readBody(req));
        const updated = await repo.updateWorker(orgId, workerDetailMatch[1], body);
        if (!updated) return sendError(res, 404, 'WORKER_NOT_FOUND', 'Worker not found.', reqOrigin);
        await repo.logAudit({ organizationId: orgId, actorUserId: claims.sub, actorType: 'user', action: 'worker.updated', targetType: 'worker', targetId: workerDetailMatch[1] });
        sendJson(res, 200, updated, reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/certificates') {
        if (!hasPermission(claims.roleCode, 'certificates:read')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        const items = await repo.listCertificates(orgId, {
          q: (url.searchParams.get('q') || '').trim().toLowerCase(),
          status: url.searchParams.get('status') || '',
        });
        sendJson(res, 200, { items, total: items.length, page: 1, pageSize: 25 }, reqOrigin);
        return;
      }

      const revokeMatch = pathname.match(/^\/certificates\/([^/]+)\/revoke$/);
      if (req.method === 'POST' && revokeMatch) {
        if (!hasPermission(claims.roleCode, 'certificates:revoke')) return sendError(res, 403, 'FORBIDDEN', 'Role lacks certificates:revoke permission.', reqOrigin);
        const certId = revokeMatch[1];
        const body = RevokeSchema.parse(await readBody(req));
        const revRes = await repo.revokeCertificate(orgId, certId, claims.sub, body.reasonCode, body.reasonDetails);
        if (revRes.notFound) return sendError(res, 404, 'CERTIFICATE_NOT_FOUND', 'Certificate not found.', reqOrigin);
        if (revRes.alreadyRevoked) return sendError(res, 409, 'CERTIFICATE_ALREADY_REVOKED', 'Certificate is already revoked.', reqOrigin);
        await repo.logAudit({ organizationId: orgId, actorUserId: claims.sub, actorType: 'user', action: 'cert.revoked', targetType: 'certificate', targetId: certId, metadata: { certificateCode: revRes.certificateCode, reasonCode: body.reasonCode } });
        sendJson(res, 200, { status: 'revoked' }, reqOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/devices/register') {
        if (!hasPermission(claims.roleCode, 'devices:manage')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        const body = DeviceRegisterSchema.parse(await readBody(req));
        if (!isValidDevicePublicKey(body.algorithm, body.publicKeySpkiB64)) {
          return sendError(res, 400, 'INVALID_DEVICE_PUBLIC_KEY', 'Public key must be a valid SPKI key matching the selected algorithm.', reqOrigin);
        }
        sendJson(res, 201, await repo.registerDevice(orgId, body), reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/training/analytics') {
        if (!hasPermission(claims.roleCode, 'analytics:read')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        sendJson(res, 200, await repo.getAnalytics(orgId), reqOrigin);
        return;
      }

      if (req.method === 'POST' && pathname === '/assessments/submit') {
        if (!hasPermission(claims.roleCode, 'workers:write')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        const body = z.object({
          workerId: z.string().uuid(),
          moduleCode: z.enum(['FIRE_SAFETY_01', 'GAS_CONFINED_02']),
          localeUsed: z.enum(['en', 'hi', 'sat']).default('en'),
          rawResponses: z.array(z.record(z.unknown())),
        }).parse(await readBody(req));
        if (!repo.submitWebAssessment) return sendError(res, 501, 'NOT_SUPPORTED', 'Web assessment submit requires Postgres repo.', reqOrigin);
        const result = await repo.submitWebAssessment(orgId, claims.sub, body);
        if (!result) return sendError(res, 404, 'WORKER_NOT_FOUND', 'Worker not found.', reqOrigin);
        sendJson(res, 201, result, reqOrigin);
        return;
      }

      if (req.method === 'GET' && pathname === '/audit-logs') {
        if (!hasPermission(claims.roleCode, 'audit:read')) return sendError(res, 403, 'FORBIDDEN', 'Insufficient permissions.', reqOrigin);
        const items = await repo.listAuditLogs(orgId, (url.searchParams.get('action') || '').trim().toLowerCase());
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

  return { server, repo };
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const port = Number(process.env.PORT || process.env.API_PORT || 4000);
  const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
  const { server, repo } = createApiServer();
  server.listen(port, host, () => {
    console.log(`SAFETYVERSE API (${repo.kind}) listening on http://${host}:${port}/api/v1`);
  });
}
