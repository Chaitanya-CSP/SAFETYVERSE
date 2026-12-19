import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateSigningKeyPair,
  signCertificatePayload,
  verifyCertificateOffline,
} from './sv1Crypto.mjs';

function makePayload(alg, kid, overrides = {}) {
  return {
    ver: 1,
    alg,
    kid,
    cid: 'SV-2026-000101',
    wid: 'W-101',
    wnm: 'Ramesh Kumar',
    org: 'ORG01',
    iss: 'sv-device-01',
    mod: 'FIRE_SAFETY_01',
    scr: 91.5,
    loc: 'hi',
    iat: '2026-12-19T04:00:00Z',
    exp: '2027-12-19T04:00:00Z',
    ori: 'offline_device',
    ...overrides,
  };
}

test('Valid ES256 and Ed25519 SV1 certificates verify offline and stay compact (< 550 bytes)', async () => {
  for (const alg of ['ES256', 'Ed25519']) {
    const kp = await generateSigningKeyPair(alg);
    const kid = `key-${alg.toLowerCase()}`;
    const registry = new Map([[kid, { algorithm: alg, publicKeySpkiB64: kp.publicKeySpkiB64, status: 'active' }]]);
    const signed = await signCertificatePayload(makePayload(alg, kid), kp.privateKey);

    assert.ok(signed.envelope.length < 550, `Envelope too large (${signed.envelope.length} bytes)`);
    const res = await verifyCertificateOffline({
      envelope: signed.envelope,
      trustedKeysByKid: registry,
      now: new Date('2026-12-20T00:00:00Z'),
    });
    assert.equal(res.valid, true);
    assert.equal(res.status, 'VALID_OFFLINE');
  }
});

test('Modified certificate payload fails cryptographic verification', async () => {
  const kp = await generateSigningKeyPair('ES256');
  const kid = 'key-es256';
  const registry = new Map([[kid, { algorithm: 'ES256', publicKeySpkiB64: kp.publicKeySpkiB64, status: 'active' }]]);
  const signed = await signCertificatePayload(makePayload('ES256', kid), kp.privateKey);

  // Tamper score from 91.5 -> 100 in payload segment while keeping original signature
  const [, , sigPart] = signed.envelope.split('.');
  const tamperedPayload = Buffer.from(
    signed.canonicalJson.replace('"scr":91.5', '"scr":100'),
    'utf8',
  )
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  const res = await verifyCertificateOffline({
    envelope: `SV1.${tamperedPayload}.${sigPart}`,
    trustedKeysByKid: registry,
    now: new Date('2026-12-20T00:00:00Z'),
  });
  assert.equal(res.valid, false);
  assert.equal(res.status, 'INVALID_SIGNATURE');
});

test('Untrusted key, malformed envelope, expired certificate, and revoked certificate are rejected', async () => {
  const kp = await generateSigningKeyPair('ES256');
  const kid = 'key-es256';
  const registry = new Map([[kid, { algorithm: 'ES256', publicKeySpkiB64: kp.publicKeySpkiB64, status: 'active' }]]);
  const signed = await signCertificatePayload(makePayload('ES256', kid), kp.privateKey);

  // Malformed
  const badFmt = await verifyCertificateOffline({ envelope: 'PLAIN-TEXT-NO-SIG', trustedKeysByKid: registry });
  assert.equal(badFmt.status, 'INVALID_FORMAT');

  // Unknown key
  const unknownKey = await verifyCertificateOffline({ envelope: signed.envelope, trustedKeysByKid: new Map() });
  assert.equal(unknownKey.status, 'UNTRUSTED_ISSUER_KEY');

  // Expired
  const expired = await verifyCertificateOffline({
    envelope: signed.envelope,
    trustedKeysByKid: registry,
    now: new Date('2028-01-01T00:00:00Z'),
  });
  assert.equal(expired.valid, false);
  assert.equal(expired.status, 'EXPIRED');

  // Revoked
  const revoked = await verifyCertificateOffline({
    envelope: signed.envelope,
    trustedKeysByKid: registry,
    revokedCodes: new Set(['SV-2026-000101']),
    now: new Date('2026-12-20T00:00:00Z'),
  });
  assert.equal(revoked.valid, false);
  assert.equal(revoked.status, 'REVOKED');
});
