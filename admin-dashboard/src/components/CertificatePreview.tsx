import QRCode from 'qrcode';
import { Award, CheckCircle2, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MANDATORY_MODULES } from '../i18n/translations';
import type { CertificateStatus, Locale } from '../types/domain';

interface CertificatePreviewProps {
  locale: Locale;
  certificateCode?: string;
  workerName?: string;
  workerCode?: string;
  organizationName?: string;
  moduleCode?: 'FIRE_SAFETY_01' | 'GAS_CONFINED_02';
  scorePct?: number;
  issuedAt?: string;
  expiresAt?: string;
  signatureAlgorithm?: 'ES256' | 'Ed25519';
  status?: CertificateStatus;
  isTemplatePreview?: boolean;
}

const HEADINGS: Record<
  Locale,
  {
    eyebrow: string;
    title: string;
    certifiesThat: string;
    completedLine: string;
    competenciesLabel: string;
    competencies: string[];
    labels: {
      workerId: string;
      score: string;
      issued: string;
      expires: string;
      certId: string;
      algorithm: string;
      issuer: string;
    };
    scopeTitle: string;
    scopeBody: string;
  }
> = {
  en: {
    eyebrow: 'VERIFIED SAFETY CREDENTIAL',
    title: 'Practical Safety Assessment',
    certifiesThat: 'Awarded to',
    completedLine: 'For completing the interactive safety module & passing practical assessment in',
    competenciesLabel: 'Verified Skills',
    competencies: ['Hazard Recognition', 'PPE Selection', 'Procedure Sequencing'],
    labels: {
      workerId: 'ID',
      score: 'Score',
      issued: 'Issued',
      expires: 'Valid Until',
      certId: 'Credential ID',
      algorithm: 'Crypto Proof',
      issuer: 'Issued By',
    },
    scopeTitle: 'Scope Notice',
    scopeBody:
      'Documents completion of a virtual vocational safety training assessment only. Does not replace mandatory physical drills, site work permits, supervision, or statutory certification.',
  },
  hi: {
    eyebrow: 'सत्यापित सुरक्षा प्रमाण पत्र',
    title: 'व्यावहारिक सुरक्षा मूल्यांकन',
    certifiesThat: 'प्रदान किया गया',
    completedLine: 'इंटरैक्टिव सुरक्षा प्रशिक्षण मॉड्यूल और व्यावहारिक मूल्यांकन उत्तीर्ण करने हेतु:',
    competenciesLabel: 'सत्यापित दक्षताएं',
    competencies: ['खतरे की पहचान', 'PPE चयन', 'प्रक्रिया क्रम'],
    labels: {
      workerId: 'आईडी',
      score: 'अंक',
      issued: 'जारी तिथि',
      expires: 'वैधता',
      certId: 'प्रमाण पत्र आईडी',
      algorithm: 'हस्ताक्षर',
      issuer: 'जारीकर्ता',
    },
    scopeTitle: 'दायरा एवं सूचना',
    scopeBody:
      'यह केवल आभासी सुरक्षा प्रशिक्षण मूल्यांकन की पूर्णता का प्रमाण है। यह अनिवार्य भौतिक अभ्यास, कार्य परमिट या कानूनी प्रमाणन का विकल्प नहीं है।',
  },
  sat: {
    eyebrow: 'ᱥᱟᱹᱵᱩᱫ ᱨᱩᱠᱷᱤᱭᱟᱹ ᱥᱟᱨᱴᱤᱯᱷᱤᱠᱮᱴ',
    title: 'ᱨᱩᱠᱷᱤᱭᱟᱹ ᱥᱮᱪᱮᱫ ᱛᱚᱞᱟᱥ',
    certifiesThat: 'ᱮᱢ ᱟᱠᱟᱱᱟ',
    completedLine: 'ᱥᱮᱪᱮᱫ ᱢᱚᱰᱭᱩᱞ ᱟᱨ ᱛᱚᱞᱟᱥ ᱯᱩᱨᱟᱹᱣ ᱞᱟᱹᱜᱤᱫ:',
    competenciesLabel: 'ᱛᱚᱞᱟᱥ ᱟᱠᱟᱱ ᱜᱩᱱ',
    competencies: ['Hazard Recognition', 'PPE Selection', 'Procedure Sequencing'],
    labels: {
      workerId: 'ᱟᱭᱰᱤ',
      score: 'ᱱᱚᱢᱵᱚᱨ',
      issued: 'ᱮᱢ ᱢᱟᱹᱦᱤᱛ',
      expires: 'ᱢᱩᱪᱟᱹᱫ ᱢᱟᱹᱦᱤᱛ',
      certId: 'ᱥᱟᱨᱴᱤᱯᱷᱤᱠᱮᱴ ᱟᱭᱰᱤ',
      algorithm: 'ᱥᱤᱜᱽᱱᱮᱪᱟᱨ',
      issuer: 'ᱡᱟᱹᱨᱤ ᱠᱟᱹᱢᱤᱭᱟᱹ',
    },
    scopeTitle: 'Scope Notice',
    scopeBody:
      'Documents completion of a virtual safety training assessment only. Does not replace mandatory physical drills, work permits, or statutory certification.',
  },
};

export function CertificatePreview({
  locale,
  certificateCode = 'UNISSUED-TEMPLATE',
  workerName = '—',
  workerCode = '—',
  organizationName = 'Organization Name',
  moduleCode = 'FIRE_SAFETY_01',
  scorePct,
  issuedAt = '—',
  expiresAt = '—',
  signatureAlgorithm = 'ES256',
  status = 'active',
  isTemplatePreview = true,
}: CertificatePreviewProps) {
  const text = HEADINGS[locale];
  const mod = MANDATORY_MODULES.find((m) => m.code === moduleCode) ?? MANDATORY_MODULES[0];
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qrContent = isTemplatePreview
      ? `SAFETYVERSE:TEMPLATE:${mod.code}`
      : `SV1-CERT:${certificateCode}|WID:${workerCode}|MOD:${mod.code}|SCR:${scorePct ?? 0}`;

    QRCode.toDataURL(qrContent, {
      width: 152,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#171C22', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [certificateCode, isTemplatePreview, mod.code, scorePct, workerCode]);

  const isRevoked = !isTemplatePreview && status === 'revoked';
  const badgeText = isTemplatePreview
    ? 'TEMPLATE'
    : status === 'revoked'
      ? 'REVOKED'
      : status === 'expired'
        ? 'EXPIRED'
        : 'VERIFIED · ACTIVE';

  return (
    <article className="overflow-hidden rounded-[12px] border border-[#171C22] bg-[#F5F4EF] p-3 shadow-sm print:border print:bg-white print:p-0 print:shadow-none">
      {/* Dark Bento Credential Banner */}
      <div
        className="rounded-[8px] bg-[#171C22] px-6 py-5 text-white"
        style={{
          backgroundImage: 'radial-gradient(#2E3742 1px, transparent 1px)',
          backgroundSize: '14px 14px',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#F28C28] text-[#171C22]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-[0.14em]">SAFETYVERSE</span>
                <span className="rounded-full bg-[#252D35] px-2 py-0.5 font-mono text-[10px] text-[#C8D0D8]">
                  {mod.code}
                </span>
              </div>
              <p className="text-xs text-[#9AA5B1]">{organizationName}</p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-bold tracking-wide ${
              isRevoked
                ? 'border-[#C7473B] bg-[#4F1915] text-[#FAECEB]'
                : 'border-[#237A57] bg-[#143628] text-[#B4DACB]'
            }`}
          >
            {isRevoked ? (
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-[#F28C28]" aria-hidden="true" />
            )}
            <span>{badgeText}</span>
          </span>
        </div>

        <div className="mt-5 border-t border-[#252D35] pt-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F28C28]">
            {text.eyebrow}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">{text.title}</h2>
        </div>
      </div>

      {/* Bento Content Grid */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_184px]">
        {/* Left Column: Recipient + Stats */}
        <div className="flex flex-col gap-3">
          <div className="rounded-[8px] border border-[#D9DEE2] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4C5661]">
                {text.certifiesThat}
              </span>
              <span className="rounded-full border border-[#D9DEE2] bg-[#FAF9F5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#171C22]">
                {text.labels.workerId}: {workerCode}
              </span>
            </div>

            <p className="mt-1.5 text-3xl font-bold tracking-tight text-[#171C22]">{workerName}</p>
            <p className="mt-2 text-xs text-[#4C5661]">{text.completedLine}</p>
            <p className="mt-1 text-sm font-bold text-[#171C22]">{mod.title[locale]}</p>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {text.competencies.map((comp) => (
                <span
                  key={comp}
                  className="inline-flex items-center gap-1 rounded-full border border-[#B4DACB] bg-[#E6F3EE] px-2.5 py-1 text-[11px] font-semibold text-[#1B6044]"
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>{comp}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[8px] border border-[#D9DEE2] bg-white p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4C5661]">
                {text.labels.score}
              </p>
              <p className="mt-1 text-xl font-bold text-[#171C22] tabular-nums">
                {scorePct !== undefined ? `${scorePct.toFixed(0)}%` : '—'}
              </p>
            </div>

            <div className="rounded-[8px] border border-[#D9DEE2] bg-white p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4C5661]">
                {text.labels.issued}
              </p>
              <p className="mt-1.5 font-mono text-xs font-semibold text-[#171C22] tabular-nums">
                {issuedAt}
              </p>
            </div>

            <div className="rounded-[8px] border border-[#D9DEE2] bg-white p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4C5661]">
                {text.labels.expires}
              </p>
              <p className="mt-1.5 font-mono text-xs font-semibold text-[#171C22] tabular-nums">
                {expiresAt}
              </p>
            </div>

            <div className="rounded-[8px] border border-[#D9DEE2] bg-white p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4C5661]">
                {text.labels.algorithm}
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1 font-mono text-xs font-bold text-[#171C22]">
                <Award className="h-3.5 w-3.5 text-[#F28C28]" aria-hidden="true" />
                <span>{signatureAlgorithm}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: QR Verification Dock */}
        <div className="flex flex-col items-center justify-between rounded-[8px] border border-[#D9DEE2] bg-white p-4 text-center">
          <div className="w-full">
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#526C80]">
              {text.labels.certId}
            </p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold text-[#171C22]">
              {certificateCode}
            </p>
          </div>

          <div className="my-3 rounded-[8px] border border-[#D9DEE2] bg-[#FAF9F5] p-2">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR verification code for ${certificateCode}`}
                className="h-32 w-32 rounded-[4px] bg-white"
              />
            ) : (
              <div className="flex h-32 w-32 items-center justify-center text-[10px] text-[#4C5661]">
                Generating QR...
              </div>
            )}
          </div>

          <div className="w-full rounded-[6px] bg-[#171C22] px-2.5 py-1.5 text-white">
            <p className="font-mono text-[10px] font-bold tracking-wider">
              {isTemplatePreview ? 'TEMPLATE QR' : 'SCAN TO VERIFY'}
            </p>
            <p className="text-[9px] text-[#C8D0D8]">{text.labels.issuer}: {organizationName}</p>
          </div>
        </div>
      </div>

      {/* Footer Scope Disclaimer */}
      <p className="mt-3 rounded-[6px] border border-[#D9DEE2] bg-white px-4 py-2.5 text-[10px] leading-relaxed text-[#4C5661]">
        <strong>{text.scopeTitle}:</strong> {text.scopeBody}
      </p>
    </article>
  );
}
