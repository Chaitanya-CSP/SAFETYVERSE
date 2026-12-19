import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const ROLE_PERMISSIONS = {
  super_admin: new Set([
    'org:manage', 'users:manage', 'workers:manage', 'workers:read', 'workers:write',
    'training:manage', 'training:read', 'certificates:read', 'certificates:verify',
    'certificates:revoke', 'devices:manage', 'keys:manage', 'analytics:read', 'audit:read',
  ]),
  org_admin: new Set([
    'workers:manage', 'workers:read', 'workers:write', 'training:manage', 'training:read',
    'certificates:read', 'certificates:verify', 'certificates:revoke', 'devices:manage',
    'analytics:read', 'audit:read',
  ]),
  safety_officer: new Set([
    'workers:read', 'workers:write', 'training:read', 'certificates:read',
    'certificates:verify', 'analytics:read',
  ]),
  auditor: new Set([
    'workers:read', 'training:read', 'certificates:read', 'certificates:verify',
    'analytics:read', 'audit:read',
  ]),
};

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const [, salt, expectedHex] = storedHash.split('$');
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

function b64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromB64url(input) {
  const norm = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(norm + '='.repeat((4 - (norm.length % 4)) % 4), 'base64').toString('utf8');
}

export function signJwt(payload, secret, ttlSeconds = 900) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ ...payload, iat: now, exp: now + ttlSeconds }));
  const sig = b64url(createHmac('sha256', secret).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

export function verifyJwt(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = b64url(createHmac('sha256', secret).update(`${header}.${body}`).digest());
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const claims = JSON.parse(fromB64url(body));
    if (!claims.exp || claims.exp <= Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}

export function hasPermission(roleCode, permission) {
  const perms = ROLE_PERMISSIONS[roleCode];
  return Boolean(perms && perms.has(permission));
}
