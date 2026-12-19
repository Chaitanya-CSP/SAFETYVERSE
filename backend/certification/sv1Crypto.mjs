import { createHash, webcrypto } from 'node:crypto';

const subtle = webcrypto.subtle;

export function toBase64Url(bytes) {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function fromBase64Url(input) {
  const norm = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

export function canonicalizePayload(payload) {
  const ordered = {
    alg: payload.alg,
    cid: payload.cid,
    exp: payload.exp,
    iat: payload.iat,
    iss: payload.iss,
    kid: payload.kid,
    loc: payload.loc,
    mod: payload.mod,
    org: payload.org,
    ori: payload.ori,
    scr: Number(payload.scr),
    ver: 1,
    wid: payload.wid,
    wnm: payload.wnm,
  };
  return JSON.stringify(ordered);
}

export function sha256Hex(textOrBytes) {
  return createHash('sha256').update(textOrBytes).digest('hex');
}

export async function generateSigningKeyPair(algorithm = 'ES256') {
  if (algorithm === 'ES256') {
    const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const spki = Buffer.from(await subtle.exportKey('spki', kp.publicKey)).toString('base64');
    return { algorithm, privateKey: kp.privateKey, publicKeySpkiB64: spki, fingerprint: sha256Hex(Buffer.from(spki, 'base64')) };
  }
  if (algorithm === 'Ed25519') {
    const kp = await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    const spki = Buffer.from(await subtle.exportKey('spki', kp.publicKey)).toString('base64');
    return { algorithm, privateKey: kp.privateKey, publicKeySpkiB64: spki, fingerprint: sha256Hex(Buffer.from(spki, 'base64')) };
  }
  throw new Error(`Unsupported algorithm: ${algorithm}`);
}

export async function signCertificatePayload(payload, privateKey) {
  const canonicalJson = canonicalizePayload(payload);
  const dataBytes = Buffer.from(canonicalJson, 'utf8');

  let sigBuf;
  if (payload.alg === 'ES256') {
    sigBuf = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, dataBytes);
  } else if (payload.alg === 'Ed25519') {
    sigBuf = await subtle.sign({ name: 'Ed25519' }, privateKey, dataBytes);
  } else {
    throw new Error(`Unsupported algorithm: ${payload.alg}`);
  }

  const signatureB64Url = toBase64Url(new Uint8Array(sigBuf));
  const envelope = `SV1.${toBase64Url(dataBytes)}.${signatureB64Url}`;
  return {
    envelope,
    canonicalJson,
    signatureB64Url,
    payloadSha256: sha256Hex(dataBytes),
  };
}

export async function verifyCertificateOffline({
  envelope,
  trustedKeysByKid,
  revokedCodes = new Set(),
  now = new Date(),
}) {
  const parts = String(envelope || '').trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'SV1' || !parts[1] || !parts[2]) {
    return { valid: false, status: 'INVALID_FORMAT' };
  }

  let payloadBytes;
  let sigBytes;
  let payload;
  try {
    payloadBytes = fromBase64Url(parts[1]);
    sigBytes = fromBase64Url(parts[2]);
    payload = JSON.parse(Buffer.from(payloadBytes).toString('utf8'));
  } catch {
    return { valid: false, status: 'INVALID_PAYLOAD' };
  }

  if (!payload || payload.ver !== 1 || !payload.kid || !payload.cid || !payload.alg) {
    return { valid: false, status: 'INVALID_PAYLOAD' };
  }

  const keyRecord = trustedKeysByKid.get(payload.kid);
  if (!keyRecord) {
    return { valid: false, status: 'UNTRUSTED_ISSUER_KEY', payload };
  }
  if (keyRecord.status === 'revoked') {
    return { valid: false, status: 'ISSUER_KEY_REVOKED', payload };
  }
  if (keyRecord.algorithm !== payload.alg) {
    return { valid: false, status: 'ALGORITHM_MISMATCH', payload };
  }

  const spkiBytes = Buffer.from(keyRecord.publicKeySpkiB64, 'base64');
  let sigValid = false;
  if (payload.alg === 'ES256') {
    const pub = await subtle.importKey('spki', spkiBytes, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    sigValid = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, sigBytes, payloadBytes);
  } else if (payload.alg === 'Ed25519') {
    const pub = await subtle.importKey('spki', spkiBytes, { name: 'Ed25519' }, false, ['verify']);
    sigValid = await subtle.verify({ name: 'Ed25519' }, pub, sigBytes, payloadBytes);
  } else {
    return { valid: false, status: 'UNSUPPORTED_ALGORITHM', payload };
  }

  if (!sigValid) {
    return { valid: false, status: 'INVALID_SIGNATURE', payload };
  }

  if (revokedCodes.has(payload.cid)) {
    return { valid: false, status: 'REVOKED', payload };
  }

  const expMs = Date.parse(payload.exp);
  if (Number.isNaN(expMs) || expMs <= now.getTime()) {
    return { valid: false, status: 'EXPIRED', payload };
  }

  return {
    valid: true,
    status: 'VALID_OFFLINE',
    payload,
    payloadSha256: sha256Hex(payloadBytes),
  };
}
