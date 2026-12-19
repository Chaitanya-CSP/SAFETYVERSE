import { QrCode, ShieldCheck } from 'lucide-react';
import { MANDATORY_MODULES } from '../i18n/translations';
import type { Locale } from '../types/domain';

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
  isTemplatePreview?: boolean;
}

const HEADINGS: Record<Locale, { title: string; subtitle: string; labels: { worker: string; id: string; module: string; score: string; issued: string; expires: string; certId: string } }> = {
  en: {
    title: 'SAFETY TRAINING COMPLETION CERTIFICATE',
    subtitle: 'Virtual Vocational Safety Assessment Record',
    labels: {
      worker: 'Worker Name',
      id: 'Worker ID',
      module: 'Training Module',
      score: 'Assessment Score',
      issued: 'Issue Date',
      expires: 'Expiry Date',
      certId: 'Certificate ID',
    },
  },
  hi: {
    title: 'सुरक्षा प्रशिक्षण पूर्णता प्रमाण पत्र',
    subtitle: 'आभासी व्यावसायिक सुरक्षा मूल्यांकन रिकॉर्ड (समीक्षा लंबित)',
    labels: {
      worker: 'कामगार का नाम',
      id: 'कामगार आईडी',
      module: 'प्रशिक्षण मॉड्यूल',
      score: 'मूल्यांकन अंक',
      issued: 'जारी तिथि',
      expires: 'समाप्ति तिथि',
      certId: 'प्रमाण पत्र आईडी',
    },
  },
  sat: {
    title: 'ᱨᱩᱠᱷᱤᱭᱟᱹ ᱥᱮᱪᱮᱫ ᱥᱟᱨᱴᱤᱯᱷᱤᱠᱮᱴ',
    subtitle: 'Virtual safety training record (Santali text pending review)',
    labels: {
      worker: 'ᱠᱟᱹᱢᱤᱭᱟᱹ ᱧᱩᱛᱩᱢ',
      id: 'ᱠᱟᱹᱢᱤᱭᱟᱹ ᱟᱭᱰᱤ',
      module: 'ᱥᱮᱪᱮᱫ ᱢᱚᱰᱭᱩᱞ',
      score: 'ᱱᱚᱢᱵᱚᱨ',
      issued: 'ᱮᱢ ᱢᱟᱹᱦᱤᱛ',
      expires: 'ᱢᱩᱪᱟᱹᱫ ᱢᱟᱹᱦᱤᱛ',
      certId: 'ᱥᱟᱨᱴᱤᱯᱷᱤᱠᱮᱴ ᱟᱭᱰᱤ',
    },
  },
};

export function CertificatePreview({
  locale,
  certificateCode = 'UNISSUED-TEMPLATE',
  workerName = '—',
  workerCode = '—',
  organizationName = 'Organization Name (Bound on Issuance)',
  moduleCode = 'FIRE_SAFETY_01',
  scorePct,
  issuedAt = '—',
  expiresAt = '—',
  isTemplatePreview = true,
}: CertificatePreviewProps) {
  const text = HEADINGS[locale];
  const mod = MANDATORY_MODULES.find((m) => m.code === moduleCode) ?? MANDATORY_MODULES[0];

  return (
    <article className="overflow-hidden rounded-[4px] border-2 border-[#171C22] bg-white">
      <div className="flex items-center justify-between bg-[#171C22] px-6 py-4 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-[4px] bg-[#F28C28] text-[#171C22]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-wider">SAFETYVERSE</p>
            <p className="text-[11px] text-[#C8D0D8]">{organizationName}</p>
          </div>
        </div>
        <span className="rounded-[4px] border border-[#526C80] bg-[#252D35] px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#F5F4EF]">
          {isTemplatePreview ? 'LAYOUT PREVIEW' : 'SIGNED RECORD'}
        </span>
      </div>
      <div className="h-1.5 w-full bg-[#F28C28]" />

      <div className="p-6">
        <div className="border-b border-[#D9DEE2] pb-4">
          <h2 className="text-lg font-bold tracking-tight text-[#171C22]">{text.title}</h2>
          <p className="mt-1 text-xs text-[#4C5661]">{text.subtitle}</p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-[1fr_140px]">
          <dl className="grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2">
            <div>
              <dt className="font-medium text-[#4C5661]">{text.labels.worker}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-[#171C22]">{workerName}</dd>
            </div>
            <div>
              <dt className="font-medium text-[#4C5661]">{text.labels.id}</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[#171C22]">{workerCode}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-medium text-[#4C5661]">{text.labels.module}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-[#171C22]">
                {mod.code} — {mod.title[locale]}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#4C5661]">{text.labels.score}</dt>
              <dd className="mt-0.5 text-sm font-bold text-[#171C22] tabular-nums">
                {scorePct !== undefined ? `${scorePct.toFixed(1)}%` : '—'}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#4C5661]">{text.labels.certId}</dt>
              <dd className="mt-0.5 font-mono text-xs font-semibold text-[#171C22]">{certificateCode}</dd>
            </div>
            <div>
              <dt className="font-medium text-[#4C5661]">{text.labels.issued}</dt>
              <dd className="mt-0.5 font-medium text-[#171C22] tabular-nums">{issuedAt}</dd>
            </div>
            <div>
              <dt className="font-medium text-[#4C5661]">{text.labels.expires}</dt>
              <dd className="mt-0.5 font-medium text-[#171C22] tabular-nums">{expiresAt}</dd>
            </div>
          </dl>

          <div className="flex flex-col items-center justify-center rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3 text-center">
            <QrCode className="h-20 w-20 text-[#252D35]" aria-hidden="true" />
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-[#4C5661]">
              {isTemplatePreview ? 'QR Reserved' : 'SV1 Signed QR'}
            </p>
            <p className="mt-0.5 text-[10px] text-[#4C5661]">ES256 / Ed25519</p>
          </div>
        </div>

        <p className="mt-5 border-t border-[#D9DEE2] pt-3 text-[11px] leading-relaxed text-[#4C5661]">
          <strong>Scope Notice:</strong> Documents completion of a virtual safety training assessment only. Does not replace mandatory physical drills, workplace authorization, permit-to-work approval, supervision, or legally required certification.
        </p>
      </div>
    </article>
  );
}
