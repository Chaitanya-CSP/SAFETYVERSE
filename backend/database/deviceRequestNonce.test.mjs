import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import test from 'node:test';
import { createLocalDatabase } from './localStore.mjs';
import { createSqliteRepo } from './sqliteRepo.mjs';

function seededDevice() {
  const db = createLocalDatabase(':memory:');
  const orgId = randomUUID();
  const deviceId = randomUUID();
  const keyId = 'dev-test-key';
  const now = new Date().toISOString();
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const publicKeySpkiB64 = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

  db.prepare('INSERT INTO organizations (id, code, name, created_at) VALUES (?, ?, ?, ?)')
    .run(orgId, 'ORG-TEST', 'Test Organisation', now);
  db.prepare("INSERT INTO signing_devices (id, organization_id, device_code, status, created_at) VALUES (?, ?, ?, 'active', ?)")
    .run(deviceId, orgId, 'DEVICE-TEST-01', now);
  db.prepare(`INSERT INTO trusted_public_keys
    (id, key_id, organization_id, signing_device_id, key_scope, algorithm, public_key_spki_b64, key_fingerprint, status, valid_from, valid_until)
    VALUES (?, ?, ?, ?, 'device_issuer', 'ES256', ?, ?, 'active', ?, ?)`)
    .run(randomUUID(), keyId, orgId, deviceId, publicKeySpkiB64, randomUUID(), now, new Date(Date.now() + 86400000).toISOString());

  return { db, repo: createSqliteRepo(db), deviceId, keyId, publicKeySpkiB64 };
}

test('device auth key lookup returns only an active device issuer key bound to the active device', async () => {
  const { db, repo, keyId, publicKeySpkiB64 } = seededDevice();
  try {
    const found = await repo.getDeviceAuthKey('DEVICE-TEST-01', keyId);
    assert.ok(found);
    assert.equal(found.key_id, keyId);
    assert.equal(found.public_key_spki_b64, publicKeySpkiB64);
    assert.equal(await repo.getDeviceAuthKey('DEVICE-TEST-01', 'unknown-key'), undefined);

    db.prepare("UPDATE signing_devices SET status = 'revoked' WHERE device_code = ?").run('DEVICE-TEST-01');
    assert.equal(await repo.getDeviceAuthKey('DEVICE-TEST-01', keyId), undefined);
  } finally {
    db.close();
  }
});

test('device auth key lookup rejects keys outside their validity window', async () => {
  const { db, repo, keyId } = seededDevice();
  try {
    db.prepare('UPDATE trusted_public_keys SET valid_until = ? WHERE key_id = ?')
      .run(new Date(Date.now() - 1000).toISOString(), keyId);
    assert.equal(await repo.getDeviceAuthKey('DEVICE-TEST-01', keyId), undefined);

    db.prepare('UPDATE trusted_public_keys SET valid_from = ?, valid_until = ? WHERE key_id = ?')
      .run(new Date(Date.now() + 60000).toISOString(), new Date(Date.now() + 86400000).toISOString(), keyId);
    assert.equal(await repo.getDeviceAuthKey('DEVICE-TEST-01', keyId), undefined);
  } finally {
    db.close();
  }
});

test('device request nonce claim is atomic and rejects replay for the same device', async () => {
  const { db, repo, deviceId } = seededDevice();
  try {
    const nonce = Buffer.alloc(24, 9).toString('base64url');
    const expiry = new Date(Date.now() + 300000).toISOString();
    assert.equal(await repo.consumeDeviceNonce(deviceId, nonce, expiry), true);
    assert.equal(await repo.consumeDeviceNonce(deviceId, nonce, expiry), false);
  } finally {
    db.close();
  }
});

test('expired nonce records are pruned and may be claimed again', async () => {
  const { db, repo, deviceId } = seededDevice();
  try {
    const nonce = Buffer.alloc(24, 3).toString('base64url');
    assert.equal(await repo.consumeDeviceNonce(deviceId, nonce, new Date(Date.now() - 1000).toISOString()), true);
    assert.equal(await repo.consumeDeviceNonce(deviceId, nonce, new Date(Date.now() + 300000).toISOString()), true);
  } finally {
    db.close();
  }
});
