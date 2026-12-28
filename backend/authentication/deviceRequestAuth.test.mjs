import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { buildDeviceRequestSigningInput, verifyDeviceRequestSignature } from './deviceRequestAuth.mjs';

function makeSignedRequest(algorithm) {
  const pair = algorithm === 'ES256'
    ? generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
    : generateKeyPairSync('ed25519');
  const publicKeySpkiB64 = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const method = 'POST';
  const rawPathAndQuery = '/api/v1/sync/push?batch=one';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = Buffer.alloc(24, 7).toString('base64url');
  const bodyBytes = Buffer.from('{"deviceCode":"TEST-01","events":[]}', 'utf8');
  const signingInput = buildDeviceRequestSigningInput({ method, rawPathAndQuery, timestamp, nonce, bodyBytes });
  const signature = sign(algorithm === 'ES256' ? 'sha256' : null, Buffer.from(signingInput), pair.privateKey).toString('base64url');

  return { algorithm, publicKeySpkiB64, method, rawPathAndQuery, timestamp, nonce, bodyBytes, signature };
}

test('verifies valid ES256 device request signature', () => {
  const request = makeSignedRequest('ES256');
  assert.deepEqual(verifyDeviceRequestSignature(request), { valid: true });
});

test('verifies valid Ed25519 device request signature', () => {
  const request = makeSignedRequest('Ed25519');
  assert.deepEqual(verifyDeviceRequestSignature(request), { valid: true });
});

test('rejects body, method, path, and signature tampering', () => {
  const request = makeSignedRequest('ES256');
  assert.equal(verifyDeviceRequestSignature({ ...request, bodyBytes: Buffer.from('tampered') }).reason, 'signature_mismatch');
  assert.equal(verifyDeviceRequestSignature({ ...request, method: 'PUT' }).reason, 'signature_mismatch');
  assert.equal(verifyDeviceRequestSignature({ ...request, rawPathAndQuery: '/api/v1/sync/push?batch=two' }).reason, 'signature_mismatch');
  assert.equal(verifyDeviceRequestSignature({ ...request, signature: Buffer.alloc(64, 1).toString('base64url') }).valid, false);
});

test('rejects stale timestamps and malformed nonces', () => {
  const request = makeSignedRequest('Ed25519');
  assert.equal(verifyDeviceRequestSignature({ ...request, nowMs: (Number(request.timestamp) + 301) * 1000 }).reason, 'timestamp_out_of_window');
  assert.equal(verifyDeviceRequestSignature({ ...request, nonce: 'short' }).reason, 'invalid_nonce');
});

test('rejects a public key used with the wrong algorithm', () => {
  const request = makeSignedRequest('Ed25519');
  assert.equal(verifyDeviceRequestSignature({ ...request, algorithm: 'ES256' }).reason, 'key_algorithm_mismatch');
});

test('rejects malformed public keys and non-canonical signatures', () => {
  const request = makeSignedRequest('ES256');
  assert.equal(verifyDeviceRequestSignature({ ...request, publicKeySpkiB64: 'bm90LWEtcHVibGljLWtleQ==' }).reason, 'invalid_public_key');
  assert.equal(verifyDeviceRequestSignature({ ...request, signature: 'abc=' }).reason, 'invalid_signature_encoding');
});
