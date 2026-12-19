import { BarChart3 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState, ErrorBanner, LoadingState, Panel } from '../components/ui';
import { ApiError, api } from '../services/api';
import type { TrainingAnalytics } from '../types/domain';

export function AnalyticsPage() {
  const [data, setData] = useState<TrainingAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getTrainingAnalytics();
      setData(res);
    } catch (err) {
      setData(null);
      setError(err instanceof ApiError ? err.message : 'Unable to fetch training analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const passFailData = data
    ? [
        { name: 'Passed', value: data.passCount, color: '#237A57' },
        { name: 'Failed', value: data.failCount, color: '#C7473B' },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="space-y-5">
      <div className="border-b border-[#D9DEE2] pb-4">
        <h1 className="text-xl font-bold tracking-tight text-[#171C22]">Training &amp; Compliance Analytics</h1>
        <p className="mt-1 text-xs text-[#4C5661]">
          Charts render strictly from PostgreSQL assessment records. No fabricated metrics or sample series are displayed.
        </p>
      </div>

      {error && <ErrorBanner title="Analytics API unavailable" message={error} onRetry={() => void load()} />}

      {loading ? (
        <LoadingState label="Aggregating competency metrics..." />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Panel title="Pass / Fail Distribution" description="Validated assessment attempts.">
            {passFailData.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={passFailData} dataKey="value" nameKey="name" outerRadius={86} label>
                      {passFailData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No assessment attempts recorded"
                description="Pass and fail counts populate automatically from verified assessment_attempts rows."
              />
            )}
          </Panel>

          <Panel title="Module-Wise Completion" description="Completed vs. in-progress workers per mandatory module.">
            {data && data.byModule.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byModule}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="moduleCode" tick={{ fontSize: 11, fill: '#4C5661' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#4C5661' }} allowDecimals={false} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="completed" name="Completed" fill="#237A57" />
                    <Bar dataKey="inProgress" name="In Progress" fill="#526C80" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No module progress rows"
                description="Module breakdowns appear once worker training_progress events sync to the backend."
              />
            )}
          </Panel>

          <Panel title="Workforce Competency Gaps" description="Accuracy across Hazard Recognition, PPE Selection, and Procedure Sequencing.">
            {data && data.competencyGaps.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.competencyGaps} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 12, fill: '#4C5661' }} />
                    <YAxis type="category" dataKey="competency" width={140} tick={{ fontSize: 11, fill: '#4C5661' }} />
                    <Tooltip />
                    <Bar dataKey="accuracyPct" name="Accuracy (%)" fill="#F28C28" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No competency breakdown yet"
                description="Competency accuracy bars populate from server-validated raw_responses once assessments are submitted."
              />
            )}
          </Panel>

          <Panel title="Certificate Expiry Forecast" description="Active certificates grouped by days remaining until expiry.">
            {data && data.certificateExpiryBuckets.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.certificateExpiryBuckets}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#4C5661' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#4C5661' }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Certificates" fill="#D9A441" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No expiry data available"
                description="Expiry buckets populate when active signed certificates exist in PostgreSQL."
              />
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
