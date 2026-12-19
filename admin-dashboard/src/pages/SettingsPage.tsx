import { Accessibility, Globe, Server } from 'lucide-react';
import { Button, Panel, StatusBadge } from '../components/ui';
import { useAppContext } from '../hooks/useAppContext';
import { LOCALE_OPTIONS } from '../i18n/translations';
import { getApiBaseUrl } from '../services/api';

export function SettingsPage() {
  const {
    locale,
    setLocale,
    fontScale,
    setFontScale,
    highContrast,
    setHighContrast,
    isOnline,
    apiStatus,
    refreshApiHealth,
  } = useAppContext();

  return (
    <div className="space-y-5">
      <div className="border-b border-[#D9DEE2] pb-4">
        <h1 className="text-xl font-bold tracking-tight text-[#171C22]">Language, Accessibility &amp; Diagnostics</h1>
        <p className="mt-1 text-xs text-[#4C5661]">
          Verify English, Hindi (Devanagari), and Santali (Ol Chiki) typography plus live API connectivity status.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel
          title="Interface Language"
          description="Switches document lang attribute, font family, and translated UI chrome."
        >
          <div className="space-y-2.5">
            {LOCALE_OPTIONS.map((opt) => {
              const selected = locale === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setLocale(opt.code)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-[4px] border px-4 py-3 text-left transition-colors ${
                    selected
                      ? 'border-[#F28C28] bg-[#FBF3E0]/45'
                      : 'border-[#D9DEE2] bg-white hover:bg-[#FAF9F5]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Globe className="h-4 w-4 text-[#526C80]" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-[#171C22]">{opt.nativeLabel}</p>
                      <p className="text-[11px] text-[#4C5661]">{opt.note}</p>
                    </div>
                  </div>
                  {selected && <StatusBadge tone="success" label="Active" />}
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel
          title="Accessibility Controls"
          description="Applies persistent readability preferences to this browser."
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-[4px] border border-[#D9DEE2] p-3.5">
              <div className="flex items-start gap-2.5">
                <Accessibility className="mt-0.5 h-4 w-4 text-[#526C80]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[#171C22]">Larger Interface Text</p>
                  <p className="text-xs text-[#4C5661]">Scales base typography to 112.5% for easier reading.</p>
                </div>
              </div>
              <Button
                variant={fontScale === 'large' ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={fontScale === 'large'}
                onClick={() => setFontScale(fontScale === 'large' ? 'default' : 'large')}
              >
                {fontScale === 'large' ? 'Enabled' : 'Standard'}
              </Button>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-[4px] border border-[#D9DEE2] p-3.5">
              <div>
                <p className="text-sm font-semibold text-[#171C22]">High-Contrast Borders</p>
                <p className="text-xs text-[#4C5661]">Darkens structural borders and muted text tokens.</p>
              </div>
              <Button
                variant={highContrast ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={highContrast}
                onClick={() => setHighContrast(!highContrast)}
              >
                {highContrast ? 'Enabled' : 'Standard'}
              </Button>
            </div>
          </div>
        </Panel>

        <Panel
          title="System Connectivity Diagnostics"
          description="Real runtime values — zero mocked connection statuses."
          className="lg:col-span-2"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4C5661]">Browser Network</p>
              <div className="mt-2">
                <StatusBadge tone={isOnline ? 'success' : 'danger'} label={isOnline ? 'Online' : 'Offline'} />
              </div>
            </div>
            <div className="rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4C5661]">Backend API Health</p>
              <div className="mt-2">
                <StatusBadge
                  tone={apiStatus === 'connected' ? 'success' : apiStatus === 'checking' ? 'warning' : 'danger'}
                  label={apiStatus}
                />
              </div>
            </div>
            <div className="rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4C5661]">Configured Endpoint</p>
              <p className="mt-2 flex items-center gap-1.5 break-all font-mono text-xs text-[#171C22]">
                <Server className="h-3.5 w-3.5 shrink-0 text-[#526C80]" aria-hidden="true" />
                <span>{getApiBaseUrl()}</span>
              </p>
            </div>
          </div>
          <div className="mt-4">
            <Button variant="secondary" size="sm" onClick={() => void refreshApiHealth()}>
              Re-check /health Endpoint
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
