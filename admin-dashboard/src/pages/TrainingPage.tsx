import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Flame,
  Languages,
  PlayCircle,
  ShieldAlert,
  Wind,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Button, Panel, StatusBadge } from '../components/ui';
import { useAppContext } from '../hooks/useAppContext';
import { MANDATORY_MODULES } from '../i18n/translations';
import type { Locale } from '../types/domain';

interface PracticeQuestion {
  moduleCode: 'FIRE_SAFETY_01' | 'GAS_CONFINED_02';
  competency: string;
  prompt: Record<Locale, string>;
  options: Array<{ id: string; text: Record<Locale, string> }>;
  correctOptionId: string;
  explanation: Record<Locale, string>;
}

const SAMPLE_PRACTICE_QUESTIONS: PracticeQuestion[] = [
  {
    moduleCode: 'FIRE_SAFETY_01',
    competency: 'Procedure Sequencing',
    prompt: {
      en: 'A fire in a solvent storage rack is spreading rapidly with dark smoke. What is your primary action?',
      hi: 'सॉल्वेंट रैक में आग तेजी से फैल रही है और काला धुआं भर रहा है। आपकी पहली कार्रवाई क्या होगी?',
      sat: 'ᱥᱮᱸᱜᱮᱞ ᱞᱚᱜᱚᱱ ᱯᱟᱥᱱᱟᱣᱜ ᱠᱟᱱᱟ ᱟᱨ ᱫᱷᱩᱸᱣᱟᱹ ᱯᱮᱨᱮᱡ ᱟᱠᱟᱱᱟ᱾ ᱯᱩᱭᱞᱩ ᱪᱮᱫ ᱮᱢ ᱪᱤᱠᱟᱹᱭᱟ?',
    },
    options: [
      {
        id: 'evacuate',
        text: {
          en: 'Activate the fire alarm, alert coworkers, and evacuate immediately to the assembly point',
          hi: 'फायर अलार्म बजाएं, साथियों को सचेत करें और तुरंत असेंबली पॉइंट की ओर निकलें',
          sat: 'ᱟᱞᱟᱨᱢ ᱵᱟᱡᱟᱣ ᱠᱟᱛᱮ ᱞᱚᱜᱚᱱ ᱟᱥᱮᱢᱵᱞᱤ ᱯᱚᱭᱮᱱᱴ ᱛᱮ ᱚᱰᱚᱠᱚᱜ ᱢᱮ',
        },
      },
      {
        id: 'approach',
        text: {
          en: 'Walk closer into the smoke to fight the fire alone',
          hi: 'धुएं के पास जाकर अकेले आग बुझाने की कोशिश करें',
          sat: 'ᱫᱷᱩᱸᱣᱟᱹ ᱥᱩᱨ ᱥᱮᱱ ᱠᱟᱛᱮ ᱮᱠᱞᱟ ᱤᱬᱤᱡ ᱨᱮᱱᱟᱜ ᱠᱩᱨᱩᱢᱩᱴᱩ',
        },
      },
      {
        id: 'lift',
        text: {
          en: 'Take the cargo lift down',
          hi: 'नीचे जाने के लिए लिफ्ट का उपयोग करें',
          sat: 'ᱞᱤᱯᱷᱴ ᱛᱮ ᱞᱟᱛᱟᱨ ᱥᱮᱱᱚᱜ ᱢᱮ',
        },
      },
    ],
    correctOptionId: 'evacuate',
    explanation: {
      en: 'Never approach spreading fires or use lifts during a fire. Sound the alarm and evacuate via clear exits.',
      hi: 'फैलती आग के पास न जाएं और लिफ्ट का उपयोग न करें। अलार्म बजाकर सुरक्षित मार्ग से बाहर निकलें।',
      sat: 'ᱯᱟᱥᱱᱟᱣᱜ ᱥᱮᱸᱜᱮᱞ ᱥᱩᱨ ᱟᱞᱚᱢ ᱥᱮᱱᱚᱜᱼᱟ ᱟᱨ ᱞᱤᱯᱷᱴ ᱟᱞᱚᱢ ᱵᱮᱵᱷᱟᱨᱟ᱾',
    },
  },
  {
    moduleCode: 'GAS_CONFINED_02',
    competency: 'Hazard Recognition & Rescue',
    prompt: {
      en: 'A coworker collapses inside a storage tank with an active gas alarm. You have no SCBA or rescue training. What must you do?',
      hi: 'गैस अलार्म के बीच एक सहकर्मी टैंक के अंदर गिर गया है। आपके पास SCBA या बचाव प्रशिक्षण नहीं है। आपको क्या करना चाहिए?',
      sat: 'ᱜᱮᱥ ᱟᱞᱟᱨᱢ ᱛᱟᱞᱟ ᱨᱮ ᱢᱤᱫ ᱥᱟᱶᱛᱮᱱᱤᱡ ᱴᱮᱸᱠ ᱵᱷᱤᱛᱨᱤ ᱨᱮ ᱧᱩᱨ ᱟᱠᱟᱱᱟ᱾ ᱟᱢ ᱴᱷᱮᱱ SCBA ᱵᱟᱹᱱᱩᱜᱼᱟ᱾ ᱪᱮᱫ ᱮᱢ ᱪᱤᱠᱟᱹᱭᱟ?',
    },
    options: [
      {
        id: 'call_rescue',
        text: {
          en: 'Stay outside, sound alarm, cordon off the area, and call the trained rescue team',
          hi: 'बाहर रहें, अलार्म बजाएं, क्षेत्र घेरें और प्रशिक्षित बचाव दल को बुलाएं',
          sat: 'ᱵᱟᱦᱨᱮ ᱛᱟᱦᱮᱸᱱ ᱢᱮ, ᱟᱞᱟᱨᱢ ᱵᱟᱡᱟᱣ ᱢᱮ ᱟᱨ ᱴᱨᱮᱱᱰ ᱨᱮᱥᱠᱭᱩ ᱫᱚᱞ ᱦᱚᱦᱚ ᱠᱚᱢᱮ',
        },
      },
      {
        id: 'enter_fast',
        text: {
          en: 'Hold your breath and climb inside quickly to pull them out',
          hi: 'सांस रोककर जल्दी से अंदर जाएं और उन्हें बाहर खींचें',
          sat: 'ᱥᱟᱦᱮᱫ ᱛᱷᱤᱨ ᱠᱟᱛᱮ ᱞᱚᱜᱚᱱ ᱵᱷᱤᱛᱨᱤ ᱛᱮ ᱵᱚᱞᱚᱱ ᱢᱮ',
        },
      },
    ],
    correctOptionId: 'call_rescue',
    explanation: {
      en: 'Never enter an unsafe confined space for an untrained rescue; untrained rescuers often become additional fatalities.',
      hi: 'बिना प्रशिक्षण बचाव के लिए असुरक्षित सीमित स्थान में कभी न जाएं; इससे बचावकर्मी भी जान गंवा सकते हैं।',
      sat: 'ᱵᱟᱝ ᱥᱮᱪᱮᱫ ᱛᱮ ᱵᱟᱧᱪᱟᱣ ᱞᱟᱹᱜᱤᱫ ᱵᱷᱤᱛᱨᱤ ᱟᱞᱚᱢ ᱵᱚᱞᱚᱱᱟ᱾',
    },
  },
];

export function TrainingPage() {
  const { locale } = useAppContext();
  const [activePracticeMod, setActivePracticeMod] = useState<'FIRE_SAFETY_01' | 'GAS_CONFINED_02'>('FIRE_SAFETY_01');
  const [selectedOption, setSelectedOption] = useState<string | null>(null);

  const practiceQ =
    SAMPLE_PRACTICE_QUESTIONS.find((q) => q.moduleCode === activePracticeMod) ?? SAMPLE_PRACTICE_QUESTIONS[0];

  return (
    <div className="space-y-5">
      <div className="border-b border-[#D9DEE2] pb-4">
        <h1 className="text-xl font-bold tracking-tight text-[#171C22]">Training Modules</h1>
        <p className="mt-1 text-xs text-[#4C5661]">
          Mandatory curriculum blueprint, multilingual review gate, and interactive competency preview.
        </p>
      </div>

      {/* Interactive Assessment Previewer for Better Understanding */}
      <Panel
        title="Interactive Safety Assessment Preview"
        description="Try a real localized scenario question in English, Hindi, or Santali (uses the same scoring rules as the mobile app)."
        actions={
          <div className="flex gap-2">
            <Button
              variant={activePracticeMod === 'FIRE_SAFETY_01' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                setActivePracticeMod('FIRE_SAFETY_01');
                setSelectedOption(null);
              }}
            >
              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Fire Safety</span>
            </Button>
            <Button
              variant={activePracticeMod === 'GAS_CONFINED_02' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                setActivePracticeMod('GAS_CONFINED_02');
                setSelectedOption(null);
              }}
            >
              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Gas &amp; Confined Space</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusBadge tone="info" label={`Competency: ${practiceQ.competency}`} />
            <span className="font-mono text-[11px] text-[#4C5661]">Locale: {locale.toUpperCase()}</span>
          </div>

          <p className="text-sm font-semibold text-[#171C22]">{practiceQ.prompt[locale]}</p>

          <div className="grid grid-cols-1 gap-2">
            {practiceQ.options.map((opt) => {
              const isPicked = selectedOption === opt.id;
              const isCorrect = opt.id === practiceQ.correctOptionId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOption(opt.id)}
                  className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-[4px] border px-4 py-2.5 text-left text-xs font-medium transition-colors ${
                    isPicked
                      ? isCorrect
                        ? 'border-[#237A57] bg-[#E6F3EE] text-[#1B6044]'
                        : 'border-[#C7473B] bg-[#FAECEB] text-[#7D231B]'
                      : 'border-[#D9DEE2] bg-white text-[#171C22] hover:bg-[#FAF9F5]'
                  }`}
                >
                  <span>{opt.text[locale]}</span>
                  {isPicked &&
                    (isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#237A57]" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-[#C7473B]" aria-hidden="true" />
                    ))}
                </button>
              );
            })}
          </div>

          {selectedOption && (
            <div
              role="status"
              className={`rounded-[4px] border p-3 text-xs leading-relaxed ${
                selectedOption === practiceQ.correctOptionId
                  ? 'border-[#B4DACB] bg-[#E6F3EE] text-[#1B6044]'
                  : 'border-[#E5B5B0] bg-[#FAECEB] text-[#7D231B]'
              }`}
            >
              <strong>
                {selectedOption === practiceQ.correctOptionId ? 'Correct Decision: ' : 'Unsafe Choice: '}
              </strong>
              {practiceQ.explanation[locale]}
            </div>
          )}
        </div>
      </Panel>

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
                    Live completion rates and weak-area metrics are tracked in Analytics from real synced attempts.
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
