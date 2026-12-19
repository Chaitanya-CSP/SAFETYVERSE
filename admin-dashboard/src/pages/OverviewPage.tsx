import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Database,
  FileBadge,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Button,
  EmptyState,
  ErrorBanner,
  LoadingState,
  Panel,
  StatusBadge,
} from '../components/ui';
import { useAppContext } from '../hooks/useAppContext';
import { MANDATORY_MODULES } from '../i18n/translations';
import { ApiError, api } from '../services/api';
import type { DashboardOverview } from '../types/domain';

export function OverviewPage() {
  const { t, locale, apiStatus, refreshApiHealth } = useAppContext();
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await api.getOverview();
      setData(overview);
    } catch (err) {
      setData(null);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load dashboard metrics from the backend database.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const kpis = [
    { label: t.overview.totalWorkers, value: data ? String(data.totalWorkers) : '—', icon: Users, tone: 'text-[#526C80]' },
    { label: t.overview.activeWorkers, value: data ? String(data.activeWorkers) : '—', icon: CheckCircle2, tone: 'text-[#237A57]' },
    { label: t.overview.completedTraining, value: data ? String(data.completedTrainings) : '—', icon: BookOpen, tone: 'text-[#237A57]' },
    { label: t.overview.pendingTraining, value: data ? String(data.pendingTrainings) : '—', icon: Clock, tone: 'text-[#8A6214]' },
    {
      label: t.overview.passRate,
      value: data && data.passRatePct !== null ? `${data.passRatePct.toFixed(1)}%` : '—',
      icon: BarChart3,
      tone: 'text-[#171C22]',
    },
    { label: t.overview.expiringCerts, value: data ? String(data.expiringCertificates) : '—', icon: AlertTriangle, tone: 'text-[#8A6214]' },
    { label: t.overview.revokedCerts, value: data ? String(data.revokedCertificates) : '—', icon: ShieldAlert, tone: 'text-[#C7473B]' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D9DEE2] pb-4">
        <div>
          <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold tracking-tight text-[#171C22]">
            {t.overview.title}
          </h1>
          <p className="mt-1 text-xs text-[#4C5661]">{t.overview.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void refreshApiHealth();
              void load();
            }}
          >
            {t.common.refresh}
          </Button>
          <Link to="/verify">
            <Button variant="primary" size="sm">
              Open QR Verifier
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title={apiStatus === 'unreachable' ? 'Backend API Not Connected (Phase 8 Pending)' : 'Could not fetch live KPIs'}
          message={`${error} Metrics below intentionally display "—" instead of placeholder numbers.`}
          onRetry={() => void load()}
        />
      )}

      {loading ? (
        <LoadingState label="Querying organization compliance metrics..." />
      ) : (
        <section aria-label="Key Compliance Metrics">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
            {kpis.map(({ label, value, icon: Icon, tone }) => (
              <div
                key={label}
                className="flex flex-col justify-between rounded-[6px] border border-[#D9DEE2] bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#4C5661]">
                    {label}
                  </span>
                  <Icon className={`h-4 w-4 shrink-0 ${tone}`} aria-hidden="true" />
                </div>
                <p className="mt-3 text-2xl font-bold tracking-tight text-[#171C22] tabular-nums">
                  {value}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel
          title={t.overview.trendTitle}
          description="Aggregated strictly from synced assessment_attempts and training_progress rows."
          className="xl:col-span-2"
        >
          {data && data.monthlyTrend.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#4C5661' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4C5661' }} allowDecimals={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="passes" name="Passed" fill="#237A57" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="fails" name="Failed" fill="#C7473B" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              icon={Database}
              title={t.common.noRecordsTitle}
              description="Training completion trends will render automatically once workers synchronize assessment records to PostgreSQL. No synthetic chart data is shown."
              action={
                <Link to="/analytics">
                  <Button variant="secondary" size="sm">
                    Inspect Analytics Views
                  </Button>
                </Link>
              }
            />
          )}
        </Panel>

        <Panel
          title="Mandatory Safety Modules"
          description="Authoritative schema definitions from migration 0002."
          actions={
            <Link to="/training" className="text-xs font-semibold text-[#526C80] hover:text-[#171C22]">
              View details
            </Link>
          }
        >
          <ul className="space-y-3">
            {MANDATORY_MODULES.map((mod) => (
              <li
                key={mod.code}
                className="rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#526C80]">
                    {mod.code}
                  </span>
                  <StatusBadge tone="warning" label={t.status.pendingReview} />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#171C22]">{mod.title[locale]}</p>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#4C5661] tabular-nums">
                  <span>{mod.estimatedMinutes} min</span>
                  <span>Pass ≥ {mod.passingScorePct}%</span>
                  <span>Valid {mod.validityDays}d</span>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-start gap-2 rounded-[4px] border border-[#D9DEE2] bg-white p-3 text-[11px] leading-relaxed text-[#4C5661]">
            <FileBadge className="mt-0.5 h-4 w-4 shrink-0 text-[#F28C28]" aria-hidden="true" />
            <span>
              Certificates use asymmetric <code className="font-mono">SV1</code> signatures (<code className="font-mono">ES256</code> / <code className="font-mono">Ed25519</code>). You can test envelope parsing offline now inside <Link to="/verify" className="font-semibold text-[#171C22] underline">QR Verifier</Link>.
            </span>
          </div>
        </Panel>
      </div>
    </div>
  );
}
