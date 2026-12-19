import { History } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DataTable, type TableColumn } from '../components/DataTable';
import { EmptyState, ErrorBanner, LoadingState, Panel, StatusBadge } from '../components/ui';
import { ApiError, api } from '../services/api';
import type { AuditLogEntry } from '../types/domain';

export function AuditLogsPage() {
  const [actionFilter, setActionFilter] = useState('');
  const [rows, setRows] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listAuditLogs({ action: actionFilter.trim() || undefined, page: 1 });
      setRows(res.items);
    } catch (err) {
      setRows([]);
      setError(err instanceof ApiError ? err.message : 'Unable to query audit logs.');
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const columns: TableColumn<AuditLogEntry>[] = [
    {
      key: 'createdAt',
      label: 'Timestamp (UTC)',
      sortable: true,
      sortValue: (r) => r.createdAt,
      render: (r) => <span className="font-mono text-[11px] tabular-nums">{r.createdAt}</span>,
    },
    {
      key: 'action',
      label: 'Action',
      sortable: true,
      sortValue: (r) => r.action,
      render: (r) => <span className="font-mono font-semibold">{r.action}</span>,
    },
    {
      key: 'actorLabel',
      label: 'Actor',
      render: (r) => (
        <span className="inline-flex items-center gap-2">
          <StatusBadge tone="neutral" label={r.actorType} />
          <span>{r.actorLabel}</span>
        </span>
      ),
    },
    {
      key: 'targetType',
      label: 'Target',
      render: (r) => (
        <span className="font-mono text-[11px]">
          {r.targetType}
          {r.targetId ? `:${r.targetId}` : ''}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="border-b border-[#D9DEE2] pb-4">
        <h1 className="text-xl font-bold tracking-tight text-[#171C22]">Compliance &amp; Security Audit Logs</h1>
        <p className="mt-1 text-xs text-[#4C5661]">
          Immutable record of administrative actions, device enrollments, score mismatches, and certificate revocations.
        </p>
      </div>

      {error && <ErrorBanner title="Audit log stream unavailable" message={error} onRetry={() => void loadLogs()} />}

      <Panel>
        <div className="mb-4 max-w-sm">
          <label htmlFor="audit-action-filter" className="block text-xs font-semibold text-[#252D35]">
            Filter by action
          </label>
          <input
            id="audit-action-filter"
            type="search"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="e.g. cert.revoked, sync.score_mismatch"
            className="mt-1 min-h-10 w-full rounded-[4px] border border-[#C7CED4] px-3 text-sm"
          />
        </div>

        {loading ? (
          <LoadingState label="Fetching audit logs..." />
        ) : (
          <DataTable
            caption="Security and compliance audit trail"
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            emptyContent={
              <EmptyState
                icon={History}
                title="No audit events available"
                description="Audit trail entries populate automatically once the Phase 8 backend API processes logins, worker changes, sync batches, or certificate revocations."
              />
            }
          />
        )}
      </Panel>
    </div>
  );
}
