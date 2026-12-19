import { ImageUp, KeyRound, QrCode, RefreshCw, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button, Panel, StatusBadge, type StatusTone } from '../components/ui';
import { getApiBaseUrl } from '../services/api';
import { verifyCertificateEnvelope } from '../services/certVerifier';
import type { VerificationOutcome } from '../types/domain';

interface TrustedKeyItem {
  key_id: string;
  key_scope: string;
  algorithm: string;
  public_key_spki_b64: string;
  status: string;
}

const KEYRING_CACHE_KEY = 'sv_trusted_keyring_v1';

function toneForState(state: VerificationOutcome['state']): StatusTone {
  switch (state) {
    case 'VALID_SIGNATURE':
      return 'success';
    case 'KEY_REQUIRED':
      return 'info';
    case 'EXPIRED':
      return 'warning';
    default:
      return 'danger';
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function extractKidFromEnvelope(env: string): string | null {
  try {
    const parts = env.trim().split('.');
    if (parts.length !== 3 || parts[0] !== 'SV1') return null;
    const norm = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
    const json = JSON.parse(atob(padded)) as { kid?: string };
    return typeof json.kid === 'string' ? json.kid : null;
  } catch {
    return null;
  }
}

export function VerifyPage() {
  const [envelope, setEnvelope] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<VerificationOutcome | null>(null);
  const [serverStatus, setServerStatus] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const [keyring, setKeyring] = useState<TrustedKeyItem[]>(() => {
    try {
      const raw = localStorage.getItem(KEYRING_CACHE_KEY);
      return raw ? (JSON.parse(raw) as TrustedKeyItem[]) : [];
    } catch {
      return [];
    }
  });
  const [syncingKeys, setSyncingKeys] = useState(false);

  const syncTrustedKeyring = useCallback(async () => {
    setSyncingKeys(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/keys/trusted`);
      if (res.ok) {
        const data = (await res.json()) as { items?: TrustedKeyItem[] };
        if (Array.isArray(data.items)) {
          setKeyring(data.items);
          try {
            localStorage.setItem(KEYRING_CACHE_KEY, JSON.stringify(data.items));
          } catch {
            // ignore storage errors
          }
        }
      }
    } catch {
      // Keep cached offline keyring when API is unreachable
    } finally {
      setSyncingKeys(false);
    }
  }, []);

  useEffect(() => {
    void syncTrustedKeyring();
  }, [syncTrustedKeyring]);

  const runVerification = async (envStr: string, explicitPubKey: string) => {
    setChecking(true);
    setServerStatus(null);
    setScanError(null);
    try {
      let resolvedKey = explicitPubKey.trim();
      if (!resolvedKey) {
        const kid = extractKidFromEnvelope(envStr);
        const match = kid ? keyring.find((k) => k.key_id === kid && k.status === 'active') : undefined;
        if (match) {
          resolvedKey = match.public_key_spki_b64;
          setPublicKey(resolvedKey);
        }
      }

      const result = await verifyCertificateEnvelope(envStr, resolvedKey);
      setOutcome(result);

      if (result.payload?.cid) {
        try {
          const resp = await fetch(`${getApiBaseUrl()}/certificates/${encodeURIComponent(result.payload.cid)}/verify`);
          if (resp.ok) {
            const data = (await resp.json()) as { status?: string };
            if (data.status) setServerStatus(data.status.toUpperCase());
          } else if (resp.status === 404) {
            setServerStatus('NOT_IN_SERVER_REGISTRY');
          }
        } catch {
          setServerStatus('OFFLINE_SKIPPED');
        }
      }
    } finally {
      setChecking(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    await runVerification(envelope, publicKey);
  };

  const handleGenerateAndVerifySample = async () => {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey));
    const pubB64 = bytesToBase64(spki);

    const payload = {
      alg: 'ES256',
      cid: 'SV-2026-DEMO01',
      exp: new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 19) + 'Z',
      iat: new Date().toISOString().slice(0, 19) + 'Z',
      iss: 'sv-browser-demo',
      kid: 'demo-es256-01',
      loc: 'en',
      mod: 'FIRE_SAFETY_01',
      org: 'ORG01',
      ori: 'offline_device',
      scr: 92,
      ver: 1,
      wid: 'W-DEMO',
      wnm: 'Demo Worker',
    };
    const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
    const sig = new Uint8Array(
      await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, payloadBytes),
    );
    const sampleEnv = `SV1.${toBase64Url(payloadBytes)}.${toBase64Url(sig)}`;
    setEnvelope(sampleEnv);
    setPublicKey(pubB64);
    await runVerification(sampleEnv, pubB64);
  };

  const handleSimulateTamper = async () => {
    const parts = envelope.trim().split('.');
    if (parts.length !== 3) return;
    const mid = parts[1];
    const flipped = mid.slice(0, -1) + (mid.endsWith('A') ? 'B' : 'A');
    const tamperedEnv = `${parts[0]}.${flipped}.${parts[2]}`;
    setEnvelope(tamperedEnv);
    await runVerification(tamperedEnv, publicKey);
  };

  const handleQrImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    setScanError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const DetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (img: ImageBitmap) => Promise<Array<{ rawValue: string }>>;
        };
      }
    ).BarcodeDetector;

    if (!DetectorCtor) {
      setScanError('Browser BarcodeDetector API is not available here. Paste the SV1 text directly.');
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const codes = await detector.detect(bitmap);
      if (codes.length === 0 || !codes[0].rawValue) {
        setScanError('No QR code detected in the selected image.');
        return;
      }
      const raw = codes[0].rawValue;
      setEnvelope(raw);
      setPublicKey('');
      await runVerification(raw, '');
    } catch {
      setScanError('Could not decode QR code from that image.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D9DEE2] pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#171C22]">Offline QR Certificate Verifier</h1>
          <p className="mt-1 text-xs text-[#4C5661]">
            Auto-resolves trusted public keys from your offline-cached keyring (<code className="font-mono">{keyring.length}</code> active keys) and checks live revocation when online.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void syncTrustedKeyring()} disabled={syncingKeys}>
            <RefreshCw className={`h-3.5 w-3.5 ${syncingKeys ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Sync Keyring ({keyring.length})</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void handleGenerateAndVerifySample()}>
            <Sparkles className="h-3.5 w-3.5 text-[#F28C28]" aria-hidden="true" />
            <span>Generate Signed ES256 Demo</span>
          </Button>
          {envelope.trim().split('.').length === 3 && (
            <Button variant="danger" size="sm" onClick={() => void handleSimulateTamper()}>
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simulate Tampering</span>
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
        <Panel
          title="Verify Signed Envelope"
          description="Paste an SV1 string (or scan a QR image). Registered device public keys are resolved automatically."
          actions={
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#D9DEE2] bg-white px-3 text-xs font-medium text-[#171C22] hover:bg-[#F5F4EF]">
              <ImageUp className="h-3.5 w-3.5 text-[#526C80]" aria-hidden="true" />
              <span>Scan QR Image</span>
              <input type="file" accept="image/*" onChange={(e) => void handleQrImageUpload(e)} className="sr-only" />
            </label>
          }
        >
          <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
            {scanError && (
              <div role="alert" className="rounded-[4px] border border-[#E5B5B0] bg-[#FAECEB] px-3 py-2 text-xs text-[#7D231B]">
                {scanError}
              </div>
            )}

            <div>
              <label htmlFor="qr-envelope" className="block text-xs font-semibold text-[#171C22]">
                SV1 QR Payload String *
              </label>
              <span id="qr-envelope-hint" className="block text-[11px] text-[#4C5661]">
                Format: SV1.&lt;base64url(canonical_json)&gt;.&lt;base64url(signature)&gt;
              </span>
              <textarea
                id="qr-envelope"
                rows={4}
                required
                aria-describedby="qr-envelope-hint"
                value={envelope}
                onChange={(e) => setEnvelope(e.target.value)}
                placeholder="SV1.eyJhbGciOiJFUzI1NiIsLi4ufQ...."
                className="mt-1.5 w-full rounded-[4px] border border-[#C7CED4] p-3 font-mono text-xs text-[#171C22]"
              />
            </div>

            <div>
              <label htmlFor="spki-key" className="block text-xs font-semibold text-[#171C22]">
                Trusted SPKI Public Key (Auto-filled from Keyring if registered)
              </label>
              <span id="spki-key-hint" className="block text-[11px] text-[#4C5661]">
                Leave blank to auto-resolve by Key ID from cached trusted_public_keys, or paste a custom SPKI key.
              </span>
              <textarea
                id="spki-key"
                rows={3}
                aria-describedby="spki-key-hint"
                value={publicKey}
                onChange={(e) => setPublicKey(e.target.value)}
                placeholder="Auto-resolved from trusted keyring, or paste -----BEGIN PUBLIC KEY-----"
                className="mt-1.5 w-full rounded-[4px] border border-[#C7CED4] p-3 font-mono text-xs text-[#171C22]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" disabled={checking || !envelope.trim()}>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>{checking ? 'Verifying...' : 'Verify Signature'}</span>
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setEnvelope('');
                  setPublicKey('');
                  setOutcome(null);
                  setServerStatus(null);
                  setScanError(null);
                }}
              >
                Clear
              </Button>
            </div>
          </form>
        </Panel>

        <Panel
          title="Verification Result"
          description="Live cryptographic check executed in browser SubtleCrypto."
        >
          {!outcome ? (
            <div className="flex flex-col items-center justify-center rounded-[4px] border border-dashed border-[#C7CED4] bg-[#FAF9F5] px-5 py-12 text-center">
              <QrCode className="h-8 w-8 text-[#526C80]" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#171C22]">Awaiting Certificate Payload</p>
              <p className="mt-1 text-xs text-[#4C5661]">
                Paste any issued <code className="font-mono">SV1</code> string (public key auto-resolves from the cached keyring) or click <strong>Generate Signed ES256 Demo</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3">
                <span className="text-xs font-semibold text-[#252D35]">Offline Crypto Outcome</span>
                <StatusBadge tone={toneForState(outcome.state)} label={outcome.state} />
              </div>

              {serverStatus && (
                <div className="flex items-center justify-between gap-2 rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3">
                  <span className="text-xs font-semibold text-[#252D35]">Live Server Registry Status</span>
                  <StatusBadge
                    tone={serverStatus === 'ACTIVE' ? 'success' : serverStatus === 'REVOKED' ? 'danger' : 'warning'}
                    label={serverStatus}
                  />
                </div>
              )}

              <p className="text-xs leading-relaxed text-[#171C22]">{outcome.message}</p>

              {outcome.payload && (
                <dl className="divide-y divide-[#ECEBE6] rounded-[4px] border border-[#D9DEE2] text-xs">
                  <div className="flex justify-between gap-3 px-3 py-2">
                    <dt className="text-[#4C5661]">Certificate ID</dt>
                    <dd className="font-mono font-semibold text-[#171C22]">{outcome.payload.cid}</dd>
                  </div>
                  <div className="flex justify-between gap-3 px-3 py-2">
                    <dt className="text-[#4C5661]">Worker</dt>
                    <dd className="font-medium text-[#171C22]">
                      {outcome.payload.wnm} ({outcome.payload.wid})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 px-3 py-2">
                    <dt className="text-[#4C5661]">Module / Score</dt>
                    <dd className="font-semibold text-[#171C22] tabular-nums">
                      {outcome.payload.mod} · {outcome.payload.scr}%
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 px-3 py-2">
                    <dt className="text-[#4C5661]">Algorithm / Key ID</dt>
                    <dd className="font-mono text-[#171C22]">
                      {outcome.payload.alg} · {outcome.payload.kid}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 px-3 py-2">
                    <dt className="text-[#4C5661]">Issued / Expires</dt>
                    <dd className="font-mono text-[11px] text-[#171C22]">
                      {outcome.payload.iat.slice(0, 10)} → {outcome.payload.exp.slice(0, 10)}
                    </dd>
                  </div>
                </dl>
              )}

              <div className="flex items-start gap-2 rounded-[4px] border border-[#D9DEE2] bg-white p-3 text-[11px] text-[#4C5661]">
                <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#526C80]" aria-hidden="true" />
                <span>Checked at {outcome.checkedAt}.</span>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
