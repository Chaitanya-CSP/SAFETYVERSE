import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ASSESSMENT_BANKS, type AssessmentQuestion, type Competency } from '../data/assessmentBanks';
import { useAppContext } from '../hooks/useAppContext';
import { api } from '../services/api';
import type { WorkerRecord } from '../types/domain';
import { CertificatePreview } from './CertificatePreview';
import { Button, ProgressBar, StatusBadge } from './ui';

type AnswerMap = Record<
  string,
  {
    optionId?: string;
    optionIds?: string[];
    orderedIds?: string[];
  }
>;

function isQuestionCorrect(q: AssessmentQuestion, ans: AnswerMap[string] | undefined): boolean {
  if (!ans) return false;
  if (q.questionType === 'ppe_selection') {
    const picked = new Set(ans.optionIds ?? []);
    const target = new Set(q.correctOptionIds ?? []);
    if (picked.size !== target.size) return false;
    for (const id of target) if (!picked.has(id)) return false;
    return true;
  }
  if (q.questionType === 'procedure_ordering') {
    const picked = ans.orderedIds ?? [];
    const target = q.correctOrderedIds ?? [];
    return picked.length === target.length && target.every((id, idx) => picked[idx] === id);
  }
  return ans.optionId === q.correctOptionId;
}

export function AssessmentRunner({
  moduleCode,
}: {
  moduleCode: 'FIRE_SAFETY_01' | 'GAS_CONFINED_02';
}) {
  const { locale, user, notify } = useAppContext();
  const bank = ASSESSMENT_BANKS[moduleCode];

  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [savingToDb, setSavingToDb] = useState(false);
  const [issuedCertCode, setIssuedCertCode] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setWorkers([]);
      return;
    }
    api
      .listWorkers({ pageSize: 50 })
      .then((res) => setWorkers(res.items))
      .catch(() => setWorkers([]));
  }, [user]);

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<AnswerMap>(() => {
    const init: AnswerMap = {};
    for (const q of bank.questions) {
      if (q.questionType === 'procedure_ordering') {
        init[q.questionCode] = { orderedIds: q.options.map((o) => o.id) };
      }
    }
    return init;
  });
  const [submitted, setSubmitted] = useState(false);
  const [showCert, setShowCert] = useState(false);

  const resetAttempt = () => {
    const init: AnswerMap = {};
    for (const q of bank.questions) {
      if (q.questionType === 'procedure_ordering') {
        init[q.questionCode] = { orderedIds: q.options.map((o) => o.id) };
      }
    }
    setAnswers(init);
    setIndex(0);
    setSubmitted(false);
    setShowCert(false);
    setIssuedCertCode(null);
  };

  const handleFinalSubmit = async () => {
    setSubmitted(true);
    if (!selectedWorkerId || !user) return;
    setSavingToDb(true);
    try {
      const rawResponses = bank.questions.map((q) => ({
        questionCode: q.questionCode,
        ...answers[q.questionCode],
      }));
      const res = await api.submitWebAssessment({
        workerId: selectedWorkerId,
        moduleCode,
        localeUsed: locale,
        rawResponses,
      });
      if (res.certificate) {
        setIssuedCertCode(res.certificate.certificateCode);
        setShowCert(true);
        notify(`Saved attempt & issued certificate ${res.certificate.certificateCode}!`, 'success');
      } else {
        notify(`Assessment recorded (${res.evaluation.scorePct}%). Passing score is ${bank.passingScorePct}%.`, 'warning');
      }
    } catch {
      notify('Could not save result to backend.', 'danger');
    } finally {
      setSavingToDb(false);
    }
  };

  const results = useMemo(() => {
    if (!submitted) return null;
    let correct = 0;
    const compStats: Record<Competency, { earned: number; total: number }> = {
      hazard_recognition: { earned: 0, total: 0 },
      ppe_selection: { earned: 0, total: 0 },
      procedure_sequencing: { earned: 0, total: 0 },
    };

    const details = bank.questions.map((q) => {
      const ok = isQuestionCorrect(q, answers[q.questionCode]);
      compStats[q.competency].total += 1;
      if (ok) {
        correct += 1;
        compStats[q.competency].earned += 1;
      }
      return { q, ok };
    });

    const total = bank.questions.length;
    const scorePct = Math.round((correct / total) * 100);
    const passed = scorePct >= bank.passingScorePct;

    const breakdown = (Object.entries(compStats) as Array<[Competency, { earned: number; total: number }]>)
      .filter(([, s]) => s.total > 0)
      .map(([comp, s]) => ({
        competency: comp,
        pct: Math.round((s.earned / s.total) * 100),
      }));

    return { correct, incorrect: total - correct, total, scorePct, passed, breakdown, details };
  }, [answers, bank.passingScorePct, bank.questions, submitted]);

  const currentQ = bank.questions[index];
  const currentAns = answers[currentQ.questionCode];

  const moveOrder = (qCode: string, idx: number, dir: -1 | 1) => {
    const list = [...(answers[qCode]?.orderedIds ?? [])];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    setAnswers((prev) => ({ ...prev, [qCode]: { orderedIds: list } }));
  };

  if (submitted && results) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#4C5661]">
              Assessment Result ({moduleCode})
            </p>
            <p className="mt-1 text-2xl font-bold text-[#171C22] tabular-nums">
              {results.scorePct}%{' '}
              <span className="text-sm font-medium text-[#4C5661]">
                ({results.correct} / {results.total} correct · Pass ≥ {bank.passingScorePct}%)
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              tone={results.passed ? 'success' : 'danger'}
              label={results.passed ? 'PASSED — Certificate Eligible' : 'FAILED — Retake Required'}
            />
            <Button variant="secondary" size="sm" onClick={resetAttempt}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Test</span>
            </Button>
            {results.passed && (
              <Button variant="primary" size="sm" onClick={() => setShowCert((v) => !v)}>
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showCert ? 'Hide Certificate' : 'Preview Earned Certificate'}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Competency Breakdown */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {results.breakdown.map((b) => (
            <div key={b.competency} className="rounded-[4px] border border-[#D9DEE2] bg-white p-3">
              <ProgressBar
                label={b.competency.replace('_', ' ')}
                value={b.pct}
                tone={b.pct >= bank.passingScorePct ? 'success' : 'accent'}
              />
            </div>
          ))}
        </div>

        {showCert && results.passed && (() => {
          const pickedWorker = workers.find((w) => w.id === selectedWorkerId);
          return (
            <CertificatePreview
              locale={locale}
              moduleCode={moduleCode}
              certificateCode={issuedCertCode ?? 'SV-2026-PRACTICE'}
              workerName={pickedWorker?.fullName ?? 'Interactive Test Participant'}
              workerCode={pickedWorker?.workerCode ?? 'WEB-TEST'}
              organizationName="My Industrial Plant"
              scorePct={results.scorePct}
              issuedAt={new Date().toISOString().slice(0, 10)}
              expiresAt={new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 10)}
              isTemplatePreview={false}
            />
          );
        })()}

        {/* Question-by-Question Review */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#4C5661]">
            Answer Review &amp; Safety Explanations
          </h3>
          {results.details.map(({ q, ok }, i) => (
            <div
              key={q.questionCode}
              className={`rounded-[4px] border p-3 text-xs ${
                ok ? 'border-[#B4DACB] bg-[#E6F3EE]/55' : 'border-[#E5B5B0] bg-[#FAECEB]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-[#171C22]">
                  Q{i + 1}. {q.prompt[locale]}
                </p>
                {ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#237A57]" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-[#C7473B]" aria-hidden="true" />
                )}
              </div>
              {!ok && <p className="mt-1.5 text-[#7D231B]">{q.explanation[locale]}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const orderedIds = currentAns?.orderedIds ?? currentQ.options.map((o) => o.id);
  const canProceed =
    currentQ.questionType === 'ppe_selection'
      ? (currentAns?.optionIds?.length ?? 0) > 0
      : currentQ.questionType === 'procedure_ordering'
        ? orderedIds.length > 0
        : Boolean(currentAns?.optionId);

  return (
    <div className="space-y-4">
      {user && workers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] px-3.5 py-2.5">
          <label htmlFor="assessment-worker-select" className="text-xs font-semibold text-[#171C22]">
            Taking Assessment As Worker:
          </label>
          <select
            id="assessment-worker-select"
            value={selectedWorkerId}
            onChange={(e) => setSelectedWorkerId(e.target.value)}
            className="min-h-8 rounded-[4px] border border-[#C7CED4] bg-white px-2.5 text-xs text-[#171C22]"
          >
            <option value="">Practice Mode (Do not save to DB)</option>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.fullName} ({w.workerCode})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StatusBadge tone="info" label={`Question ${index + 1} of ${bank.questions.length}`} />
          <StatusBadge tone="neutral" label={currentQ.competency.replace('_', ' ')} />
          <span className="font-mono text-[11px] text-[#4C5661]">{currentQ.questionType.replace(/_/g, ' ')}</span>
        </div>
        <span className="font-mono text-[11px] text-[#4C5661]">Pass ≥ {bank.passingScorePct}%</span>
      </div>

      <ProgressBar
        label="Assessment Progress"
        value={Math.round(((index + 1) / bank.questions.length) * 100)}
      />

      <p className="text-sm font-semibold text-[#171C22]">{currentQ.prompt[locale]}</p>

      {currentQ.questionType === 'procedure_ordering' ? (
        <ul className="space-y-2">
          {orderedIds.map((optId, idx) => {
            const opt = currentQ.options.find((o) => o.id === optId);
            if (!opt) return null;
            return (
              <li
                key={optId}
                className="flex items-center justify-between gap-3 rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] px-3 py-2 text-xs"
              >
                <span className="font-medium text-[#171C22]">
                  <span className="mr-2 inline-block w-5 font-mono font-bold text-[#F28C28]">
                    {idx + 1}.
                  </span>
                  {opt.text[locale]}
                </span>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={idx === 0}
                    aria-label="Move step up"
                    onClick={() => moveOrder(currentQ.questionCode, idx, -1)}
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={idx === orderedIds.length - 1}
                    aria-label="Move step down"
                    onClick={() => moveOrder(currentQ.questionCode, idx, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : currentQ.questionType === 'ppe_selection' ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {currentQ.options.map((opt) => {
            const checked = (currentAns?.optionIds ?? []).includes(opt.id);
            return (
              <label
                key={opt.id}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[4px] border px-3.5 py-2 text-xs font-medium ${
                  checked
                    ? 'border-[#F28C28] bg-[#FBF3E0]/55 text-[#171C22]'
                    : 'border-[#D9DEE2] bg-white hover:bg-[#FAF9F5]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    const prev = currentAns?.optionIds ?? [];
                    const next = checked ? prev.filter((id) => id !== opt.id) : [...prev, opt.id];
                    setAnswers((a) => ({ ...a, [currentQ.questionCode]: { optionIds: next } }));
                  }}
                />
                <span>{opt.text[locale]}</span>
              </label>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {currentQ.options.map((opt) => {
            const selected = currentAns?.optionId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setAnswers((a) => ({ ...a, [currentQ.questionCode]: { optionId: opt.id } }))
                }
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-[4px] border px-4 py-2.5 text-left text-xs font-medium transition-colors ${
                  selected
                    ? 'border-[#F28C28] bg-[#FBF3E0]/60 text-[#171C22]'
                    : 'border-[#D9DEE2] bg-white text-[#171C22] hover:bg-[#FAF9F5]'
                }`}
              >
                <span>{opt.text[locale]}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEBE6] pt-3">
        <Button
          variant="secondary"
          size="sm"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
        >
          Previous
        </Button>

        <div className="flex items-center gap-2">
          {index < bank.questions.length - 1 ? (
            <Button
              variant="primary"
              size="sm"
              disabled={!canProceed}
              onClick={() => setIndex((i) => i + 1)}
            >
              <span>Next Question</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              disabled={!canProceed || savingToDb}
              onClick={() => void handleFinalSubmit()}
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{savingToDb ? 'Saving...' : 'Submit Assessment'}</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
