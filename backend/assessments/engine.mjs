/**
 * SAFETYVERSE Practical Assessment Engine (Shared Authoritative Scorer)
 * Used server-side for authoritative attempt validation (Phase 8) and
 * verified offline-parity against the Unity C# AssessmentEngine.
 */

export function createSeededRng(seedString) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedString.length; i += 1) {
    h ^= seedString.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function next() {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deterministicShuffle(items, rng) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildAttemptPresentation(moduleBank, shuffleSeed, randomizeQuestions = true, randomizeOptions = true) {
  const rng = createSeededRng(shuffleSeed);
  const orderedQuestions = randomizeQuestions
    ? deterministicShuffle(moduleBank.questions, rng)
    : [...moduleBank.questions];

  return orderedQuestions.map((q) => {
    const shouldShuffleOptions = randomizeOptions && q.questionType !== 'true_false';
    const options = shouldShuffleOptions ? deterministicShuffle(q.options, rng) : [...q.options];
    return {
      ...q,
      options,
    };
  });
}

function arraysEqualOrdered(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((val, idx) => val === b[idx]);
}

function setsEqual(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  const sa = new Set(a);
  const sb = new Set(b);
  if (sa.size !== sb.size) return false;
  for (const item of sa) {
    if (!sb.has(item)) return false;
  }
  return true;
}

export function evaluateQuestionResponse(question, response) {
  if (!response) return false;
  const spec = question.correctAnswer;

  switch (question.questionType) {
    case 'multiple_choice':
    case 'image_hazard_identification':
    case 'scenario_decision':
    case 'true_false':
      return response.optionId === spec.optionId;
    case 'ppe_selection':
      return setsEqual(response.optionIds, spec.optionIds);
    case 'procedure_ordering':
      return arraysEqualOrdered(response.orderedIds, spec.orderedIds);
    default:
      return false;
  }
}

export function scoreAssessmentAttempt({
  moduleBank,
  responses,
  locale = 'en',
  moduleCompleted = true,
  passingScorePctOverride,
}) {
  const responseMap = new Map();
  for (const r of responses || []) {
    if (r && r.questionCode) responseMap.set(r.questionCode, r);
  }

  let totalPoints = 0;
  let earnedPoints = 0;
  let correctCount = 0;
  let incorrectCount = 0;

  const competencyStats = {
    hazard_recognition: { earned: 0, total: 0 },
    ppe_selection: { earned: 0, total: 0 },
    procedure_sequencing: { earned: 0, total: 0 },
  };

  const questionResults = [];

  for (const q of moduleBank.questions) {
    const pts = Number(q.points ?? 1);
    totalPoints += pts;
    const comp = competencyStats[q.competency];
    if (comp) comp.total += pts;

    const resp = responseMap.get(q.questionCode);
    const isCorrect = evaluateQuestionResponse(q, resp);

    if (isCorrect) {
      earnedPoints += pts;
      correctCount += 1;
      if (comp) comp.earned += pts;
    } else {
      incorrectCount += 1;
    }

    questionResults.push({
      questionCode: q.questionCode,
      competency: q.competency,
      isCorrect,
      explanation: isCorrect ? null : (q.explanation?.[locale] ?? q.explanation?.en ?? ''),
    });
  }

  const scorePct = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 10000) / 100 : 0;
  const passingThreshold = passingScorePctOverride ?? moduleBank.passingScorePct ?? 80;
  const passed = scorePct >= passingThreshold;

  const competencyBreakdown = {};
  const weakAreas = [];
  for (const [comp, stat] of Object.entries(competencyStats)) {
    const pct = stat.total > 0 ? Math.round((stat.earned / stat.total) * 10000) / 100 : 100;
    competencyBreakdown[comp] = pct;
    if (stat.total > 0 && pct < passingThreshold) {
      weakAreas.push(comp);
    }
  }

  // Never issue a certificate merely because a module was opened
  const certificateEligible = Boolean(passed && moduleCompleted);

  return {
    scorePct,
    passingThreshold,
    passed,
    certificateEligible,
    correctCount,
    incorrectCount,
    competencyBreakdown,
    weakAreas,
    questionResults,
  };
}
