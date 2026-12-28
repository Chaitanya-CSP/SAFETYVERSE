import { createHash, createPublicKey, timingSafeEqual, verify } from 'node:crypto';

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

function decodeCanonicalBase64Url(value) {
  if (typeof value !== 'string' || !BASE64URL.test(value) || value.length % 4 === 1) return null;
  const decoded = Buffer.from(value, 'base64url');
  return decoded.toString('base64url') === value ? decoded : null;
}

function decodeSpki(value) {
  if (typeof value !== 'string' || !BASE64.test(value)) return null;
  const der = Buffer.from(value, 'base64');
  if (!der.length || der.toString('base64') !== value) return null;
  try {
    return createPublicKey({ key: der, format: 'der', type: 'spki' });
  } catch {
    return null;
  }
}

export function buildDeviceRequestSigningInput({ method, rawPathAndQuery, timestamp, nonce, bodyBytes }) {
  if (typeof method !== 'string' || !/^[A-Z]+$/.test(method)) throw new TypeError('Invalid HTTP method.');
  if (typeof rawPathAndQuery !== 'string' || !rawPathAndQuery.startsWith('/') || /[\\r\\n]/.test(rawPathAndQuery)) {
    throw new TypeError('Invalid raw request target.');
  }
  if (typeof timestamp !== 'string' || !/^\\d{1,12}$/.test(timestamp)) throw new TypeError('Invalid timestamp.');
  if (typeof nonce !== 'string' || !BASE64URL.test(nonce)) throw new TypeError('Invalid nonce.');
  if (!Buffer.isBuffer(bodyBytes) && !(bodyBytes instanceof Uint8Array)) throw new TypeError('bodyBytes must be bytes.');

  const bodyHash = createHash('sha256').update(bodyBytes).digest('hex');
  return [
    'SV-DEVICE-REQUEST-V1',
    method,
    rawPathAndQuery,
    timestamp,
    nonce,
    bodyHash,
  ].join('\\n');
}

export function verifyDeviceRequestSignature({
  algorithm,
  publicKeySpkiB64,
  signature,
  method,
  rawPathAndQuery,
  timestamp,
  nonce,
  bodyBytes,
  nowMs = Date.now(),
  maxClockSkewSeconds = 300,
}) {
  const invalid = (reason) => ({ valid: false, reason });
  if (!['ES256', 'Ed25519'].includes(algorithm)) return invalid('unsupported_algorithm');
  if (!Number.isSafeInteger(nowMs) || !Number.isFinite(maxClockSkewSeconds) || maxClockSkewSeconds < 0) return invalid('invalid_verifier_configuration');
  if (typeof timestamp !== 'string' || !/^\\d{1,12}$/.test(timestamp)) return invalid('invalid_timestamp');

  const timestampSeconds = Number(timestamp);
  if (!Number.isSafeInteger(timestampSeconds)) return invalid('invalid_timestamp');
  if (Math.abs(Math.floor(nowMs / 1000) - timestampSeconds) > maxClockSkewSeconds) return invalid('timestamp_out_of_window');

  const nonceBytes = decodeCanonicalBase64Url(nonce);
  if (!nonceBytes || nonceBytes.length < 16 || nonceBytes.length > 32) return invalid('invalid_nonce');

  const signatureBytes = decodeCanonicalBase64Url(signature);
  if (!signatureBytes || signatureBytes.length === 0) return invalid('invalid_signature_encoding');

  const publicKey = decodeSpki(publicKeySpkiB64);
  if (!publicKey) return invalid('invalid_public_key');
  if (algorithm === 'ES256' && !(publicKey.asymmetricKeyType === 'ec' && publicKey.asymmetricKeyDetails?.namedCurve === 'prime256v1')) {
    return invalid('key_algorithm_mismatch');
  }
  if (algorithm === 'Ed25519' && publicKey.asymmetricKeyType !== 'ed25519') return invalid('key_algorithm_mismatch');

  let signingInput;
  try {
    signingInput = buildDeviceRequestSigningInput({ method, rawPathAndQuery, timestamp, nonce, bodyBytes });
  } catch {
    return invalid('invalid_signing_input');
  }

  try {
    const ok = algorithm === 'ES256'
      ? verify('sha256', Buffer.from(signingInput, 'utf8'), publicKey, signatureBytes)
      : verify(null, Buffer.from(signingInput, 'utf8'), publicKey, signatureBytes);
    return ok ? { valid: true } : invalid('signature_mismatch');
  } catch {
    return invalid('malformed_signature');
  }
}
