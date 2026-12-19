import type { CertificateEnvelopePayload, VerificationOutcome } from '../types/domain';

function decodeBase64Url(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64Std(input: string): Uint8Array {
  const clean = input
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function validatePayloadFields(obj: unknown): obj is CertificateEnvelopePayload {
  if (!obj || typeof obj !== 'object') return false;
  const p = obj as Record<string, unknown>;
  const requiredStrings = ['alg', 'kid', 'cid', 'wid', 'wnm', 'org', 'iss', 'mod', 'loc', 'iat', 'exp', 'ori'];
  for (const key of requiredStrings) {
    if (typeof p[key] !== 'string' || (p[key] as string).length === 0) return false;
  }
  return p.ver === 1 && typeof p.scr === 'number' && p.scr >= 0 && p.scr <= 100;
}

/**
 * Genuine client-side SV1 QR envelope parser + WebCrypto ES256 signature verifier.
 * Operates completely offline using SPKI public keys only.
 */
export async function verifyCertificateEnvelope(
  envelope: string,
  spkiPublicKeyB64OrPem?: string,
): Promise<VerificationOutcome> {
  const checkedAt = new Date().toISOString();
  const trimmed = envelope.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'SV1' || !parts[1] || !parts[2]) {
    return {
      state: 'INVALID_FORMAT',
      message: 'Certificate string must follow the SV1.<base64url-payload>.<base64url-signature> envelope format.',
      checkedAt,
    };
  }

  let payloadBytes: Uint8Array;
  let signatureBytes: Uint8Array;
  try {
    payloadBytes = decodeBase64Url(parts[1]);
    signatureBytes = decodeBase64Url(parts[2]);
  } catch {
    return {
      state: 'INVALID_FORMAT',
      message: 'Envelope contains invalid Base64URL encoding.',
      checkedAt,
    };
  }

  let parsed: unknown;
  try {
    const jsonText = new TextDecoder('utf-8', { fatal: true }).decode(payloadBytes);
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      state: 'INVALID_PAYLOAD',
      message: 'Decoded payload is not valid UTF-8 JSON.',
      checkedAt,
    };
  }

  if (!validatePayloadFields(parsed)) {
    return {
      state: 'INVALID_PAYLOAD',
      message: 'Decoded payload is missing required SV1 certification fields or has an invalid score range.',
      checkedAt,
    };
  }

  if (parsed.alg !== 'ES256' && parsed.alg !== 'Ed25519') {
    return {
      state: 'UNSUPPORTED_ALGORITHM',
      message: `Unsupported signature algorithm: ${String(parsed.alg)}. Expected ES256 or Ed25519.`,
      payload: parsed,
      checkedAt,
    };
  }

  if (!spkiPublicKeyB64OrPem || !spkiPublicKeyB64OrPem.trim()) {
    return {
      state: 'KEY_REQUIRED',
      message:
        'Envelope structure parsed successfully. Provide a trusted SPKI public key (from /api/v1/keys/trusted) to verify cryptographic authenticity offline.',
      payload: parsed,
      signatureLengthBytes: signatureBytes.byteLength,
      checkedAt,
    };
  }

  try {
    const spkiBytes = decodeBase64Std(spkiPublicKeyB64OrPem);
    const keyBuffer = spkiBytes.buffer.slice(spkiBytes.byteOffset, spkiBytes.byteOffset + spkiBytes.byteLength) as ArrayBuffer;
    const dataBuffer = payloadBytes.buffer.slice(payloadBytes.byteOffset, payloadBytes.byteOffset + payloadBytes.byteLength) as ArrayBuffer;
    const sigBuffer = signatureBytes.buffer.slice(signatureBytes.byteOffset, signatureBytes.byteOffset + signatureBytes.byteLength) as ArrayBuffer;

    let valid = false;
    if (parsed.alg === 'ES256') {
      const cryptoKey = await crypto.subtle.importKey(
        'spki',
        keyBuffer,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify'],
      );
      valid = await crypto.subtle.verify(
        { name: 'ECDSA', hash: { name: 'SHA-256' } },
        cryptoKey,
        sigBuffer,
        dataBuffer,
      );
    } else {
      const cryptoKey = await crypto.subtle.importKey(
        'spki',
        keyBuffer,
        { name: 'Ed25519' },
        false,
        ['verify'],
      );
      valid = await crypto.subtle.verify({ name: 'Ed25519' }, cryptoKey, sigBuffer, dataBuffer);
    }

    if (!valid) {
      return {
        state: 'INVALID_SIGNATURE',
        message: 'Cryptographic signature verification FAILED. This certificate payload may have been modified or signed by an untrusted key.',
        payload: parsed,
        signatureLengthBytes: signatureBytes.byteLength,
        checkedAt,
      };
    }

    const expDate = Date.parse(parsed.exp);
    if (Number.isNaN(expDate) || expDate < Date.now()) {
      return {
        state: 'EXPIRED',
        message: 'Signature is valid, but this certificate has passed its expiry date.',
        payload: parsed,
        signatureLengthBytes: signatureBytes.byteLength,
        checkedAt,
      };
    }

    return {
      state: 'VALID_SIGNATURE',
      message:
        'Cryptographic signature verified offline against the provided public key. Check online revocation status when connected.',
      payload: parsed,
      signatureLengthBytes: signatureBytes.byteLength,
      checkedAt,
    };
  } catch (err) {
    return {
      state: 'INVALID_SIGNATURE',
      message: `Unable to verify with provided key: ${err instanceof Error ? err.message : 'Invalid SPKI key format or browser WebCrypto algorithm support.'}`,
      payload: parsed,
      signatureLengthBytes: signatureBytes.byteLength,
      checkedAt,
    };
  }
}
