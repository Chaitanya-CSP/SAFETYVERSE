import { KeyRound, QrCode, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, Panel, StatusBadge, type StatusTone } from '../components/ui';
import { verifyCertificateEnvelope } from '../services/certVerifier';
import type { VerificationOutcome } from '../types/domain';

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

export function VerifyPage() {
  const [envelope, setEnvelope] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<VerificationOutcome | null>(null);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setChecking(true);
    try {
      const result = await verifyCertificateEnvelope(envelope, publicKey);
      setOutcome(result);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-[#D9DEE2] pb-4">
        <h1 className="text-xl font-bold tracking-tight text-[#171C22]">Offline QR Certificate Verifier</h1>
        <p className="mt-1 text-xs text-[#4C5661]">
          Genuine browser-side WebCrypto verifier for compact <code className="font-mono">SV1.&lt;payload&gt;.&lt;sig&gt;</code> QR envelopes (<code className="font-mono">ES256</code> &amp; <code className="font-mono">Ed25519</code>). Operates offline using SPKI public keys only.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
        <Panel
          title="Verify Signed Envelope"
          description="Paste the scanned QR string and optional trusted SPKI public key (PEM or Base64)."
        >
          <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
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
                Trusted SPKI Public Key (PEM or Base64)
              </label>
              <span id="spki-key-hint" className="block text-[11px] text-[#4C5661]">
                Never paste a private key. Only public keys from trusted_public_keys belong here.
              </span>
              <textarea
                id="spki-key"
                rows={4}
                aria-describedby="spki-key-hint"
                value={publicKey}
                onChange={(e) => setPublicKey(e.target.value)}
                placeholder="-----BEGIN PUBLIC KEY-----&#10;...&#10;-----END PUBLIC KEY-----"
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
                Verification checks envelope format, required claims, signature integrity, and expiry timestamp. Live revocation checks require Phase 8 backend connectivity.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3">
                <span className="text-xs font-semibold text-[#252D35]">Outcome</span>
                <StatusBadge tone={toneForState(outcome.state)} label={outcome.state} />
              </div>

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
                <span>
                  Checked at {outcome.checkedAt}. Camera QR scanning for live printed certificates is scheduled for Phase 7.
                </span>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
