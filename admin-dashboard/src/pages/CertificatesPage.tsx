import { Eye, FileBadge, Printer, Search } from 'lucide-react';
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
  const { t, locale } = useAppContext();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [rows, setRows] = useState<CertificateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLocale, setPreviewLocale] = useState<Locale>(locale);
  const [previewModule, setPreviewModule] = useState<'FIRE_SAFETY_01' | 'GAS_CONFINED_02'>('FIRE_SAFETY_01');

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
  ];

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
        onClose={() => setPreviewOpen(false)}
        wide
        title="Localized Certificate Layout Preview"
        subtitle="Template only — no worker record is issued until assessment passes and cryptographic signing succeeds."
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewOpen(false)}>
              {t.common.close}
            </Button>
            <Button variant="primary" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Preview</span>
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
        </div>

        <CertificatePreview locale={previewLocale} moduleCode={previewModule} isTemplatePreview />
      </Modal>
    </div>
  );
}
