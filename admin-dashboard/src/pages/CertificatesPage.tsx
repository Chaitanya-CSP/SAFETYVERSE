import QRCode from 'qrcode';
import { Ban, Download, Eye, FileBadge, Printer, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CertificatePreview } from '../components/CertificatePreview';
import { DataTable, type TableColumn } from '../components/DataTable';
import { Modal } from '../components/Modal';
import {
  Button,
  EmptyState,
  ErrorBanner,
  LoadingState,
  Panel,
  StatusBadge,
} from '../components/ui';
import { useAppContext } from '../hooks/useAppContext';
import { LOCALE_OPTIONS } from '../i18n/translations';
import { ApiError, api } from '../services/api';
import type { CertificateRecord, CertificateStatus, Locale } from '../types/domain';

const CERT_TONE: Record<CertificateStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  active: 'success',
  pending_verification: 'warning',
  expired: 'warning',
  revoked: 'danger',
  superseded: 'neutral',
};

export function CertificatesPage() {
  const { t, locale, notify } = useAppContext();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [rows, setRows] = useState<CertificateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [selectedCert, setSelectedCert] = useState<CertificateRecord | null>(null);
  const [previewLocale, setPreviewLocale] = useState<Locale>(locale);
  const [previewModule, setPreviewModule] = useState<'FIRE_SAFETY_01' | 'GAS_CONFINED_02'>('FIRE_SAFETY_01');
  const [revokeTarget, setRevokeTarget] = useState<CertificateRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('worker_retraining_required');
  const [revokeDetails, setRevokeDetails] = useState('');
  const [revoking, setRevoking] = useState(false);

  const loadCerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listCertificates({
        q: query.trim() || undefined,
        status: statusFilter || undefined,
        page: 1,
        pageSize: 25,
      });
      setRows(res.items);
    } catch (err) {
      setRows([]);
      setError(err instanceof ApiError ? err.message : 'Unable to query certificates endpoint.');
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter]);

  useEffect(() => {
    void loadCerts();
  }, [loadCerts]);

  const columns: TableColumn<CertificateRecord>[] = [
    {
      key: 'certificateCode',
      label: 'Certificate ID',
      sortable: true,
      sortValue: (r) => r.certificateCode,
      render: (r) => <span className="font-mono font-semibold">{r.certificateCode}</span>,
    },
    {
      key: 'workerName',
      label: 'Worker',
      sortable: true,
      sortValue: (r) => r.workerName,
      render: (r) => (
        <div>
          <span className="font-medium">{r.workerName}</span>
          <span className="block font-mono text-[11px] text-[#4C5661]">{r.workerCode}</span>
        </div>
      ),
    },
    {
      key: 'moduleTitle',
      label: 'Module',
      sortable: true,
      sortValue: (r) => r.moduleCode,
      render: (r) => (
        <div>
          <span>{r.moduleTitle}</span>
          <span className="block font-mono text-[11px] text-[#4C5661]">{r.moduleCode}</span>
        </div>
      ),
    },
    {
      key: 'assessmentScorePct',
      label: 'Score',
      sortable: true,
      align: 'right',
      sortValue: (r) => r.assessmentScorePct,
      render: (r) => <span className="font-semibold tabular-nums">{r.assessmentScorePct.toFixed(1)}%</span>,
    },
    {
      key: 'expiresAt',
      label: 'Expiry',
      sortable: true,
      sortValue: (r) => r.expiresAt,
      render: (r) => <span className="tabular-nums">{r.expiresAt.slice(0, 10)}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge tone={CERT_TONE[r.status]} label={r.status.replace('_', ' ')} />,
    },
    {
      key: 'actions',
      label: 'Certificate',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedCert(r);
              setPreviewLocale(locale);
              setPreviewModule((r.moduleCode as 'FIRE_SAFETY_01' | 'GAS_CONFINED_02') || 'FIRE_SAFETY_01');
              setPreviewOpen(true);
            }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View / Download</span>
          </Button>
          {r.status !== 'revoked' && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setRevokeTarget(r);
                setRevokeReason('worker_retraining_required');
                setRevokeDetails('');
              }}
            >
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Revoke</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  const handleDownloadHtml = async (cert: CertificateRecord) => {
    const qrSvg = await QRCode.toString(
      `SV1-CERT:${cert.certificateCode}|WID:${cert.workerCode}|MOD:${cert.moduleCode}|SCR:${cert.assessmentScorePct}`,
      { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#171C22', light: '#FFFFFF' } },
    );
    const html = `<!doctype html>
<html lang="${cert.localeIssued}">
<head>
<meta charset="utf-8" />
<title>${cert.certificateCode} - SAFETYVERSE Certificate</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Inter, "Noto Sans Devanagari", "Noto Sans Ol Chiki", system-ui, sans-serif; margin: 28px; color: #171C22; background: #F5F4EF; }
  .outer { max-width: 820px; margin: 0 auto; border: 2px solid #171C22; background: #fff; padding: 6px; border-radius: 4px; }
  .inner { border: 1px solid #C7CED4; }
  .hdr { background: #171C22; color: #fff; padding: 16px 24px; display: flex; justify-content: space-between; align-items: center; }
  .bar { height: 6px; background: #F28C28; }
  .body { padding: 22px 24px; }
  .eyebrow { font-size: 10px; font-weight: 700; letter-spacing: 0.16em; color: #526C80; text-transform: uppercase; }
  h1 { margin: 4px 0 0 0; font-size: 20px; }
  .recipient { margin-top: 14px; background: #FAF9F5; border: 1px solid #D9DEE2; padding: 14px 16px; border-radius: 4px; }
  .name-row { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; }
  .name { font-size: 24px; font-weight: 700; }
  .wid { font-family: monospace; font-size: 12px; font-weight: 600; background: #fff; border: 1px solid #D9DEE2; padding: 2px 8px; border-radius: 4px; }
  .layout { display: grid; grid-template-columns: 1fr 164px; gap: 18px; margin-top: 16px; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .box { border: 1px solid #ECEBE6; padding: 10px; border-radius: 4px; }
  .lbl { font-size: 10px; font-weight: 600; text-transform: uppercase; color: #4C5661; }
  .val { font-size: 13px; font-weight: 700; margin-top: 4px; }
  .qr-box { border: 1px solid #D9DEE2; background: #FAF9F5; padding: 10px; text-align: center; border-radius: 4px; }
  .qr-box svg { width: 128px; height: 128px; background: #fff; border: 1px solid #ECEBE6; }
  .note { margin-top: 16px; padding-top: 10px; border-top: 1px solid #D9DEE2; font-size: 10px; color: #4C5661; line-height: 1.5; }
  @media print { body { margin: 0; background: #fff; } }
</style>
</head>
<body>
  <div class="outer"><div class="inner">
    <div class="hdr">
      <div><strong style="letter-spacing:0.12em">SAFETYVERSE</strong><div style="font-size:12px;color:#C8D0D8">${cert.orgName}</div></div>
      <div style="font-size:11px;font-weight:700;border:1px solid #526C80;background:#252D35;padding:4px 10px;border-radius:4px">${cert.status.toUpperCase()}</div>
    </div>
    <div class="bar"></div>
    <div class="body">
      <div class="eyebrow">OCCUPATIONAL SAFETY TRAINING RECORD</div>
      <h1>Certificate of Practical Assessment</h1>
      <div class="recipient">
        <div style="font-size:12px;color:#4C5661">This certifies that</div>
        <div class="name-row">
          <div class="name">${cert.workerName}</div>
          <div class="wid">Worker ID: ${cert.workerCode}</div>
        </div>
        <div style="font-size:12px;color:#4C5661;margin-top:8px">has completed the interactive safety training module and passed the practical assessment for</div>
        <div style="font-size:14px;font-weight:700;margin-top:4px"><span style="font-family:monospace;color:#526C80">${cert.moduleCode}</span> — ${cert.moduleTitle}</div>
      </div>
      <div class="layout">
        <div class="grid">
          <div class="box"><div class="lbl">Assessment Score</div><div class="val">${cert.assessmentScorePct.toFixed(1)}% (PASS)</div></div>
          <div class="box"><div class="lbl">Issue Date</div><div class="val">${cert.issuedAt.slice(0, 10)}</div></div>
          <div class="box"><div class="lbl">Valid Until</div><div class="val">${cert.expiresAt.slice(0, 10)}</div></div>
          <div class="box" style="grid-column:span 2"><div class="lbl">Certificate ID</div><div class="val" style="font-family:monospace">${cert.certificateCode}</div></div>
          <div class="box"><div class="lbl">Signature</div><div class="val" style="font-family:monospace">${cert.signatureAlgorithm}</div></div>
        </div>
        <div class="qr-box">
          ${qrSvg}
          <div style="font-size:10px;font-weight:700;margin-top:6px">SCAN TO VERIFY</div>
        </div>
      </div>
      <div class="note"><strong>Scope &amp; Legal Notice:</strong> Documents completion of a virtual vocational safety training assessment only. It does not replace mandatory physical drills, site work permits, competent supervision, or legally required statutory certification.</div>
    </div>
  </div></div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cert.certificateCode}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await api.revokeCertificate(revokeTarget.id, revokeReason, revokeDetails.trim() || undefined);
      notify(`Certificate ${revokeTarget.certificateCode} revoked.`, 'warning');
      setRevokeTarget(null);
      void loadCerts();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to revoke certificate.', 'danger');
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D9DEE2] pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#171C22]">Certificate Management</h1>
          <p className="mt-1 text-xs text-[#4C5661]">
            Signed QR certificate registry, expiry tracking, revocation status, and localized printable layouts.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setSelectedCert(null);
            setPreviewLocale(locale);
            setPreviewOpen(true);
          }}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Preview Certificate Layout</span>
        </Button>
      </div>

      {error && (
        <ErrorBanner title="Certificate registry unavailable" message={error} onRetry={() => void loadCerts()} />
      )}

      <Panel>
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px]">
          <div>
            <label htmlFor="cert-search" className="block text-xs font-semibold text-[#252D35]">
              Certificate ID or Worker
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4C5661]"
                aria-hidden="true"
              />
              <input
                id="cert-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by SV-2026-... or worker ID"
                className="min-h-10 w-full rounded-[4px] border border-[#C7CED4] bg-white pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cert-status" className="block text-xs font-semibold text-[#252D35]">
              Validity Status
            </label>
            <select
              id="cert-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] bg-white px-3 text-sm"
            >
              <option value="">{t.common.all}</option>
              <option value="active">Active</option>
              <option value="pending_verification">Pending Verification</option>
              <option value="expired">Expired</option>
              <option value="revoked">Revoked</option>
              <option value="superseded">Superseded</option>
            </select>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Querying certificate registry..." />
        ) : (
          <DataTable
            caption="Issued digital safety training certificates"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            emptyContent={
              <EmptyState
                icon={FileBadge}
                title="No certificates issued yet"
                description="Certificates are issued only after a worker completes a mandatory module and passes the practical assessment. Click Preview Certificate Layout to inspect the localized printable template."
                action={
                  <Button variant="secondary" size="sm" onClick={() => setPreviewOpen(true)}>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open Printable Layout Preview</span>
                  </Button>
                }
              />
            }
          />
        )}
      </Panel>

      <Modal
        open={previewOpen}
        onClose={() => {
          setPreviewOpen(false);
          setSelectedCert(null);
        }}
        wide
        title={selectedCert ? `Certificate ${selectedCert.certificateCode}` : 'Localized Certificate Layout Preview'}
        subtitle={
          selectedCert
            ? `Issued to ${selectedCert.workerName} (${selectedCert.workerCode}) · Issued Locale: ${selectedCert.localeIssued.toUpperCase()} · Signed with ${selectedCert.signatureAlgorithm}`
            : 'Template only — no worker record is issued until assessment passes and cryptographic signing succeeds.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewOpen(false)}>
              {t.common.close}
            </Button>
            {selectedCert && (
              <Button variant="secondary" onClick={() => void handleDownloadHtml(selectedCert)}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download HTML</span>
              </Button>
            )}
            <Button variant="primary" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print / Save as PDF</span>
            </Button>
          </>
        }
      >
        <div className="no-print mb-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="preview-locale" className="block text-xs font-semibold text-[#252D35]">
              Certificate Language
            </label>
            <select
              id="preview-locale"
              value={previewLocale}
              onChange={(e) => setPreviewLocale(e.target.value as Locale)}
              className="mt-1 min-h-9 rounded-[4px] border border-[#C7CED4] bg-white px-3 text-xs"
            >
              {LOCALE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeLabel}
                </option>
              ))}
            </select>
          </div>
          {!selectedCert && (
            <div>
              <label htmlFor="preview-module" className="block text-xs font-semibold text-[#252D35]">
                Module
              </label>
              <select
                id="preview-module"
                value={previewModule}
                onChange={(e) => setPreviewModule(e.target.value as 'FIRE_SAFETY_01' | 'GAS_CONFINED_02')}
                className="mt-1 min-h-9 rounded-[4px] border border-[#C7CED4] bg-white px-3 text-xs"
              >
                <option value="FIRE_SAFETY_01">FIRE_SAFETY_01</option>
                <option value="GAS_CONFINED_02">GAS_CONFINED_02</option>
              </select>
            </div>
          )}
        </div>

        <CertificatePreview
          locale={previewLocale}
          moduleCode={previewModule}
          certificateCode={selectedCert?.certificateCode}
          workerName={selectedCert?.workerName}
          workerCode={selectedCert?.workerCode}
          organizationName={selectedCert?.orgName}
          scorePct={selectedCert?.assessmentScorePct}
          issuedAt={selectedCert ? selectedCert.issuedAt.slice(0, 10) : undefined}
          expiresAt={selectedCert ? selectedCert.expiresAt.slice(0, 10) : undefined}
          signatureAlgorithm={selectedCert?.signatureAlgorithm}
          status={selectedCert?.status}
          isTemplatePreview={!selectedCert}
        />
      </Modal>

      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={revokeTarget ? `Revoke Certificate ${revokeTarget.certificateCode}` : 'Revoke Certificate'}
        subtitle="Revocation is permanent, updates public verification immediately, and writes an audit log entry."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevokeTarget(null)}>
              {t.common.cancel}
            </Button>
            <Button variant="danger" disabled={revoking} onClick={() => void handleRevoke()}>
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{revoking ? 'Revoking...' : 'Confirm Revocation'}</span>
            </Button>
          </>
        }
      >
        {revokeTarget && (
          <div className="space-y-4">
            <div className="rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3 text-xs">
              <p className="font-semibold text-[#171C22]">
                {revokeTarget.workerName} ({revokeTarget.workerCode})
              </p>
              <p className="mt-0.5 text-[#4C5661]">
                {revokeTarget.moduleCode} · Score {revokeTarget.assessmentScorePct.toFixed(1)}%
              </p>
            </div>

            <div>
              <label htmlFor="revoke-reason" className="block text-xs font-semibold text-[#171C22]">
                Revocation Reason
              </label>
              <select
                id="revoke-reason"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] bg-white px-3 text-sm"
              >
                <option value="worker_retraining_required">Worker Retraining Required</option>
                <option value="assessment_invalidated">Assessment Invalidated</option>
                <option value="score_mismatch">Score Mismatch</option>
                <option value="compromised_device_key">Compromised Device Key</option>
                <option value="duplicate_issuance">Duplicate Issuance</option>
                <option value="administrative_error">Administrative Error</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="revoke-details" className="block text-xs font-semibold text-[#171C22]">
                Notes (Optional)
              </label>
              <textarea
                id="revoke-details"
                rows={3}
                value={revokeDetails}
                onChange={(e) => setRevokeDetails(e.target.value)}
                placeholder="Reason recorded in audit logs"
                className="mt-1 w-full rounded-[4px] border border-[#C7CED4] p-2.5 text-sm"
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
