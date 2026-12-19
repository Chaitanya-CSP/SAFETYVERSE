import { Download, Eye, Plus, Search, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
import type { Locale, WorkerInput, WorkerRecord, WorkerStatus } from '../types/domain';

const WORKER_STATUS_TONE: Record<WorkerStatus, 'success' | 'neutral' | 'warning' | 'danger'> = {
  active: 'success',
  inactive: 'neutral',
  suspended: 'danger',
  archived: 'warning',
};

const INDUSTRIAL_DEPARTMENTS = [
  'Furnace & Smelting',
  'Boiler & Utilities',
  'Chemical & Solvent Storage',
  'Confined Space Maintenance',
  'Electrical & Substation',
  'Mechanical Maintenance',
  'Welding & Fabrication',
  'Material Handling & Logistics',
  'Fire & Emergency Response',
];

const INDUSTRIAL_SITES = [
  'Plant A — Main Bay',
  'Plant B — Tank Farm',
  'Furnace Bay 1',
  'Utility & Boiler House',
  'Chemical Storage Yard',
  'Substation & Switchgear Room',
  'Loading Dock & Warehouse',
];

const INDUSTRIAL_ROLES = [
  'Plant Operator',
  'Maintenance Technician',
  'Welder / Fitter',
  'Electrician',
  'Confined Space Entrant',
  'Standby Safety Attendant',
  'Shift Supervisor',
  'Material Handler',
];

export function WorkersPage() {
  const { t, notify } = useAppContext();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [rows, setRows] = useState<WorkerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const [form, setForm] = useState<WorkerInput>({
    workerCode: '',
    fullName: '',
    department: '',
    siteLocation: '',
    jobRole: '',
    preferredLocale: 'en',
    employmentStatus: 'active',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<WorkerInput | null>(null);
  const [detailData, setDetailData] = useState<Awaited<ReturnType<typeof api.getWorkerDetail>> | null>(null);
  const [updating, setUpdating] = useState(false);

  const loadWorkers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listWorkers({
        q: query.trim() || undefined,
        status: statusFilter || undefined,
        department: departmentFilter.trim() || undefined,
        page: 1,
        pageSize: 25,
      });
      setRows(res.items);
    } catch (err) {
      setRows([]);
      setError(err instanceof ApiError ? err.message : 'Unable to query workers endpoint.');
    } finally {
      setLoading(false);
    }
  }, [departmentFilter, query, statusFilter]);

  useEffect(() => {
    void loadWorkers();
  }, [loadWorkers]);

  const handleExportCsv = () => {
    if (rows.length === 0) {
      notify('No worker records available to export.', 'warning');
      return;
    }
    const header = ['Worker ID', 'Full Name', 'Department', 'Site', 'Role', 'Language', 'Status', 'Completed Modules'];
    const escape = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.workerCode,
          r.fullName,
          r.department,
          r.siteLocation,
          r.jobRole,
          r.preferredLocale,
          r.employmentStatus,
          r.completedModulesCount,
        ]
          .map(escape)
          .join(','),
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safetyverse-workers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${rows.length} worker records.`, 'success');
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.workerCode.trim() || !form.fullName.trim()) {
      setFormError('Worker ID and Full Name are required.');
      return;
    }
    setSaving(true);
    try {
      await api.createWorker({
        ...form,
        workerCode: form.workerCode.trim(),
        fullName: form.fullName.trim(),
      });
      notify(`Worker ${form.workerCode.trim()} saved.`, 'success');
      setAddOpen(false);
      setForm({
        workerCode: '',
        fullName: '',
        department: '',
        siteLocation: '',
        jobRole: '',
        preferredLocale: 'en',
        employmentStatus: 'active',
      });
      void loadWorkers();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save worker record.');
    } finally {
      setSaving(false);
    }
  };

  const openWorkerDetail = async (workerId: string) => {
    setSelectedWorkerId(workerId);
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setDetailData(null);
    try {
      const detail = await api.getWorkerDetail(workerId);
      setDetailData(detail);
      setEditForm({ ...detail.worker });
    } catch (err) {
      setDetailError(err instanceof ApiError ? err.message : 'Unable to load worker details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleUpdateWorker = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedWorkerId || !editForm || !editForm.fullName.trim()) return;
    setUpdating(true);
    try {
      await api.updateWorker(selectedWorkerId, {
        ...editForm,
        fullName: editForm.fullName.trim(),
      });
      notify(`Updated worker ${editForm.workerCode}.`, 'success');
      setDetailOpen(false);
      void loadWorkers();
    } catch (err) {
      setDetailError(err instanceof ApiError ? err.message : 'Unable to update worker.');
    } finally {
      setUpdating(false);
    }
  };

  const columns: TableColumn<WorkerRecord>[] = [
    {
      key: 'workerCode',
      label: 'Worker ID',
      sortable: true,
      sortValue: (r) => r.workerCode,
      render: (r) => <span className="font-mono font-semibold text-[#171C22]">{r.workerCode}</span>,
    },
    {
      key: 'fullName',
      label: 'Name',
      sortable: true,
      sortValue: (r) => r.fullName,
      render: (r) => <span className="font-medium">{r.fullName}</span>,
    },
    {
      key: 'department',
      label: 'Department / Site',
      sortable: true,
      sortValue: (r) => r.department ?? '',
      render: (r) => (
        <span>
          {r.department ?? '—'}
          {r.siteLocation ? <span className="block text-[11px] text-[#4C5661]">{r.siteLocation}</span> : null}
        </span>
      ),
    },
    {
      key: 'preferredLocale',
      label: 'Language',
      render: (r) => <span className="uppercase">{r.preferredLocale}</span>,
    },
    {
      key: 'completedModulesCount',
      label: 'Completed',
      sortable: true,
      align: 'right',
      sortValue: (r) => r.completedModulesCount,
      render: (r) => <span className="font-semibold tabular-nums">{r.completedModulesCount} / 2</span>,
    },
    {
      key: 'employmentStatus',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.employmentStatus,
      render: (r) => (
        <StatusBadge tone={WORKER_STATUS_TONE[r.employmentStatus]} label={r.employmentStatus} />
      ),
    },
    {
      key: 'actions',
      label: 'Details',
      align: 'right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => void openWorkerDetail(r.id)}>
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>View / Edit</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D9DEE2] pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#171C22]">Worker Management</h1>
          <p className="mt-1 text-xs text-[#4C5661]">
            Minimal worker profile records — no national IDs, phone numbers, or biometric data collected.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExportCsv} disabled={rows.length === 0}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.common.exportCsv}</span>
          </Button>
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.common.addWorker}</span>
          </Button>
        </div>
      </div>

      {error && (
        <ErrorBanner title="Worker directory unavailable" message={error} onRetry={() => void loadWorkers()} />
      )}

      <Panel>
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px_180px]">
          <div>
            <label htmlFor="worker-search" className="block text-xs font-semibold text-[#252D35]">
              {t.common.search}
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4C5661]"
                aria-hidden="true"
              />
              <input
                id="worker-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Worker ID or name"
                className="min-h-10 w-full rounded-[4px] border border-[#C7CED4] bg-white pl-9 pr-3 text-sm text-[#171C22]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="worker-status-filter" className="block text-xs font-semibold text-[#252D35]">
              Status
            </label>
            <select
              id="worker-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] bg-white px-3 text-sm text-[#171C22]"
            >
              <option value="">{t.common.all}</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div>
            <label htmlFor="worker-dept-filter" className="block text-xs font-semibold text-[#252D35]">
              Department
            </label>
            <input
              id="worker-dept-filter"
              type="text"
              list="sv-departments"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              placeholder="Select or type department"
              className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] bg-white px-3 text-sm text-[#171C22]"
            />
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading worker directory..." />
        ) : (
          <DataTable
            caption="Registered industrial workers and training status"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            emptyContent={
              <EmptyState
                icon={Users}
                title="No worker records returned"
                description="Once the backend API (Phase 8) is running and workers are registered or synced from mobile devices, records will appear here with search, sorting, and CSV export."
                action={
                  <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.common.addWorker}</span>
                  </Button>
                }
              />
            }
          />
        )}
      </Panel>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Worker Record"
        subtitle="Creates a minimal worker profile via POST /api/v1/workers."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" form="add-worker-form" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : t.common.save}
            </Button>
          </>
        }
      >
        <form id="add-worker-form" onSubmit={(e) => void handleCreate(e)} className="space-y-4" noValidate>
          {formError && <ErrorBanner title="Could not create worker" message={formError} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="new-worker-code" className="block text-xs font-semibold text-[#171C22]">
                Worker ID *
              </label>
              <input
                id="new-worker-code"
                required
                autoFocus
                value={form.workerCode}
                onChange={(e) => setForm((f) => ({ ...f, workerCode: e.target.value }))}
                className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] px-3 font-mono text-sm"
              />
            </div>

            <div>
              <label htmlFor="new-worker-name" className="block text-xs font-semibold text-[#171C22]">
                Full Name *
              </label>
              <input
                id="new-worker-name"
                required
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="new-worker-dept" className="block text-xs font-semibold text-[#171C22]">
                Department
              </label>
              <input
                id="new-worker-dept"
                list="sv-departments"
                placeholder="Select or type department"
                value={form.department ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="new-worker-site" className="block text-xs font-semibold text-[#171C22]">
                Site Location
              </label>
              <input
                id="new-worker-site"
                list="sv-sites"
                placeholder="Select or type site"
                value={form.siteLocation ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, siteLocation: e.target.value }))}
                className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="new-worker-role" className="block text-xs font-semibold text-[#171C22]">
                Job Role
              </label>
              <input
                id="new-worker-role"
                list="sv-roles"
                placeholder="Select or type job role"
                value={form.jobRole ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, jobRole: e.target.value }))}
                className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="new-worker-locale" className="block text-xs font-semibold text-[#171C22]">
                Preferred Training Language
              </label>
              <select
                id="new-worker-locale"
                value={form.preferredLocale}
                onChange={(e) => setForm((f) => ({ ...f, preferredLocale: e.target.value as Locale }))}
                className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] bg-white px-3 text-sm"
              >
                {LOCALE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </Modal>

      <datalist id="sv-departments">
        {INDUSTRIAL_DEPARTMENTS.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <datalist id="sv-sites">
        {INDUSTRIAL_SITES.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id="sv-roles">
        {INDUSTRIAL_ROLES.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>

      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        wide
        title={detailData ? `${detailData.worker.fullName} (${detailData.worker.workerCode})` : 'Worker Details'}
        subtitle="Edit profile or inspect training progress, assessment scores, and issued certificates."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDetailOpen(false)}>
              {t.common.close}
            </Button>
            {editForm && (
              <Button type="submit" form="edit-worker-form" variant="primary" disabled={updating}>
                {updating ? 'Updating...' : 'Save Changes'}
              </Button>
            )}
          </>
        }
      >
        {detailLoading ? (
          <LoadingState label="Loading worker history..." />
        ) : detailError ? (
          <ErrorBanner title="Could not load worker details" message={detailError} />
        ) : detailData && editForm ? (
          <div className="space-y-5">
            <form id="edit-worker-form" onSubmit={(e) => void handleUpdateWorker(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-worker-name" className="block text-xs font-semibold text-[#171C22]">
                  Full Name *
                </label>
                <input
                  id="edit-worker-name"
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm((f) => (f ? { ...f, fullName: e.target.value } : f))}
                  className="mt-1 min-h-9 w-full rounded-[4px] border border-[#C7CED4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-worker-status" className="block text-xs font-semibold text-[#171C22]">
                  Employment Status
                </label>
                <select
                  id="edit-worker-status"
                  value={editForm.employmentStatus}
                  onChange={(e) => setEditForm((f) => (f ? { ...f, employmentStatus: e.target.value as WorkerStatus } : f))}
                  className="mt-1 min-h-9 w-full rounded-[4px] border border-[#C7CED4] bg-white px-3 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-worker-dept" className="block text-xs font-semibold text-[#171C22]">
                  Department
                </label>
                <input
                  id="edit-worker-dept"
                  list="sv-departments"
                  value={editForm.department ?? ''}
                  onChange={(e) => setEditForm((f) => (f ? { ...f, department: e.target.value } : f))}
                  className="mt-1 min-h-9 w-full rounded-[4px] border border-[#C7CED4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-worker-site" className="block text-xs font-semibold text-[#171C22]">
                  Site Location
                </label>
                <input
                  id="edit-worker-site"
                  list="sv-sites"
                  value={editForm.siteLocation ?? ''}
                  onChange={(e) => setEditForm((f) => (f ? { ...f, siteLocation: e.target.value } : f))}
                  className="mt-1 min-h-9 w-full rounded-[4px] border border-[#C7CED4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-worker-role" className="block text-xs font-semibold text-[#171C22]">
                  Job Role
                </label>
                <input
                  id="edit-worker-role"
                  list="sv-roles"
                  value={editForm.jobRole ?? ''}
                  onChange={(e) => setEditForm((f) => (f ? { ...f, jobRole: e.target.value } : f))}
                  className="mt-1 min-h-9 w-full rounded-[4px] border border-[#C7CED4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-worker-locale" className="block text-xs font-semibold text-[#171C22]">
                  Preferred Language
                </label>
                <select
                  id="edit-worker-locale"
                  value={editForm.preferredLocale}
                  onChange={(e) => setEditForm((f) => (f ? { ...f, preferredLocale: e.target.value as Locale } : f))}
                  className="mt-1 min-h-9 w-full rounded-[4px] border border-[#C7CED4] bg-white px-3 text-sm"
                >
                  {LOCALE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.nativeLabel}
                    </option>
                  ))}
                </select>
              </div>
            </form>

            <div className="border-t border-[#D9DEE2] pt-4">
              <h2 className="text-xs font-bold uppercase tracking-wide text-[#4C5661]">
                Assessment History ({detailData.attempts.length})
              </h2>
              {detailData.attempts.length === 0 ? (
                <p className="mt-1 text-xs text-[#4C5661]">No assessment attempts recorded yet.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-xs">
                  {detailData.attempts.map((a) => (
                    <li key={a.id} className="flex items-center justify-between rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] px-3 py-2">
                      <span>
                        <strong className="font-mono">{a.moduleCode}</strong> · Attempt #{a.attemptNumber} ({a.validationStatus})
                      </span>
                      <StatusBadge
                        tone={a.passedServer ? 'success' : 'danger'}
                        label={`${a.serverScorePct ?? 0}% (${a.passedServer ? 'PASS' : 'FAIL'})`}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-[#D9DEE2] pt-4">
              <h2 className="text-xs font-bold uppercase tracking-wide text-[#4C5661]">
                Certificates ({detailData.certificates.length})
              </h2>
              {detailData.certificates.length === 0 ? (
                <p className="mt-1 text-xs text-[#4C5661]">No certificates issued yet.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-xs">
                  {detailData.certificates.map((c) => (
                    <li key={c.id} className="flex items-center justify-between rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] px-3 py-2">
                      <span>
                        <strong className="font-mono">{c.certificateCode}</strong> · {c.moduleCode} · Valid until {c.expiresAt.slice(0, 10)}
                      </span>
                      <StatusBadge tone={c.status === 'active' ? 'success' : 'danger'} label={c.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
