import { AlertTriangle, CheckSquare, Flame, Languages, ShieldAlert, Wind } from 'lucide-react';
import { Panel, StatusBadge } from '../components/ui';
import { useAppContext } from '../hooks/useAppContext';
import { MANDATORY_MODULES } from '../i18n/translations';

export function TrainingPage() {
  const { locale } = useAppContext();

  return (
    <div className="space-y-5">
      <div className="border-b border-[#D9DEE2] pb-4">
        <h1 className="text-xl font-bold tracking-tight text-[#171C22]">Training Modules</h1>
        <p className="mt-1 text-xs text-[#4C5661]">
          Mandatory curriculum blueprint and multilingual review gate. Live worker completion counts populate once connected to PostgreSQL (Phase 8).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5">
        {MANDATORY_MODULES.map((mod) => {
          const Icon = mod.code === 'FIRE_SAFETY_01' ? Flame : Wind;
          return (
            <Panel
              key={mod.code}
              title={`Module 0${mod.moduleNumber} — ${mod.title[locale]}`}
              description={`Code: ${mod.code} · Duration: ${mod.estimatedMinutes} min · Difficulty: ${mod.difficulty} · Passing threshold: ${mod.passingScorePct}%`}
              actions={
                <>
                  <StatusBadge tone="info" label="AR + 3D Fallback" />
                  <StatusBadge tone="warning" label="Under Review" />
                </>
              }
            >
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="space-y-4 lg:col-span-2">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] text-[#F28C28]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <p className="text-sm leading-relaxed text-[#252D35]">{mod.summary[locale]}</p>
                  </div>

                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#4C5661]">
                      <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Learning Objectives</span>
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs text-[#171C22]">
                      {mod.objectives.map((obj) => (
                        <li key={obj} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#526C80]" aria-hidden="true" />
                          <span>{obj}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-[4px] border border-[#E5B5B0] bg-[#FAECEB] p-3.5">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#7D231B]">
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Non-Negotiable Safety Rules</span>
                    </h3>
                    <ul className="mt-2 space-y-1 text-xs text-[#6B1D16]">
                      {mod.criticalSafetyRules.map((rule) => (
                        <li key={rule} className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="space-y-4 rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#4C5661]">
                    <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Localization Review Gate</span>
                  </h3>
                  <ul className="space-y-2.5 text-xs">
                    {mod.translationGate.map((gate) => (
                      <li
                        key={gate.locale}
                        className="flex items-center justify-between gap-2 rounded-[4px] border border-[#D9DEE2] bg-white px-3 py-2"
                      >
                        <div>
                          <p className="font-semibold text-[#171C22]">
                            {gate.locale.toUpperCase()} · {gate.scriptName}
                          </p>
                          <p className="text-[11px] text-[#4C5661]">{gate.fontName}</p>
                        </div>
                        <StatusBadge
                          tone={gate.status === 'approved' ? 'success' : 'warning'}
                          label={gate.status === 'approved' ? 'Approved' : 'Pending'}
                        />
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] leading-relaxed text-[#4C5661]">
                    Live completion rates and weak-area metrics are disabled until real worker attempts sync from field devices.
                  </p>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
