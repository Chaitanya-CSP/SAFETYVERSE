import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildAttemptPresentation, scoreAssessmentAttempt } from './engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const banks = JSON.parse(fs.readFileSync(path.join(__dirname, 'question_banks.json'), 'utf8'));

test('Question banks include en, hi, and sat prompts/options/explanations for all questions', () => {
  for (const [modCode, mod] of Object.entries(banks.modules)) {
    assert.ok(mod.questions.length >= 5, `${modCode} should have at least 5 questions`);
    for (const q of mod.questions) {
      for (const loc of ['en', 'hi', 'sat']) {
        assert.ok(q.prompt[loc], `${q.questionCode} missing prompt.${loc}`);
        assert.ok(q.explanation[loc], `${q.questionCode} missing explanation.${loc}`);
        for (const opt of q.options) {
          assert.ok(opt.text[loc], `${q.questionCode} option ${opt.id} missing text.${loc}`);
        }
      }
    }
  }
});

test('Deterministic shuffle-seed reproduces identical question & option order on resume', () => {
  const fire = banks.modules.FIRE_SAFETY_01;
  const runA = buildAttemptPresentation(fire, 'attempt-seed-42');
  const runB = buildAttemptPresentation(fire, 'attempt-seed-42');
  const runC = buildAttemptPresentation(fire, 'attempt-seed-99');

  assert.deepEqual(
    runA.map((q) => ({ code: q.questionCode, opts: q.options.map((o) => o.id) })),
    runB.map((q) => ({ code: q.questionCode, opts: q.options.map((o) => o.id) })),
  );
  assert.notDeepEqual(
    runA.map((q) => q.questionCode),
    runC.map((q) => q.questionCode),
  );
});

test('Perfect answers pass and grant certificate eligibility ONLY when moduleCompleted is true', () => {
  const fire = banks.modules.FIRE_SAFETY_01;
  const perfectResponses = [
    { questionCode: 'FS_Q1_HAZARD_IMG', optionId: 'opt_blocked_exit' },
    { questionCode: 'FS_Q2_PPE_SELECT', optionIds: ['ppe_high_vis', 'ppe_helmet', 'ppe_shoes'] },
    { questionCode: 'FS_Q3_EXTINGUISHER_MCQ', optionId: 'ext_water' },
    { questionCode: 'FS_Q4_SCENARIO_SPREADING', optionId: 'act_evacuate' },
    { questionCode: 'FS_Q5_ORDER_EVAC', orderedIds: ['step_alarm', 'step_report', 'step_exit', 'step_assembly'] },
    { questionCode: 'FS_Q6_TF_LIFT', optionId: 'false' },
  ];

  const eligible = scoreAssessmentAttempt({
    moduleBank: fire,
    responses: perfectResponses,
    locale: 'hi',
    moduleCompleted: true,
  });
  assert.equal(eligible.scorePct, 100);
  assert.equal(eligible.passed, true);
  assert.equal(eligible.certificateEligible, true);
  assert.equal(eligible.weakAreas.length, 0);

  // Module merely opened (not completed) -> NEVER certificate eligible
  const merelyOpened = scoreAssessmentAttempt({
    moduleBank: fire,
    responses: perfectResponses,
    locale: 'hi',
    moduleCompleted: false,
  });
  assert.equal(merelyOpened.passed, true);
  assert.equal(merelyOpened.certificateEligible, false);
});

test('Wrong answers return localized explanations, competency gaps, and fail below threshold', () => {
  const gas = banks.modules.GAS_CONFINED_02;
  const badResponses = [
    { questionCode: 'GC_Q1_HAZARD_ODORLESS', optionId: 'true' },
    { questionCode: 'GC_Q2_DETECTOR_READING', optionId: 'gd_safe' },
    { questionCode: 'GC_Q3_PPE_SELECT', optionIds: ['ppe_dust_mask'] },
    { questionCode: 'GC_Q4_RESCUE_SCENARIO', optionId: 'res_hold_breath' },
    { questionCode: 'GC_Q5_PERMIT_ORDER', orderedIds: ['gc_permit', 'gc_test', 'gc_vent', 'gc_loto'] },
  ];

  const result = scoreAssessmentAttempt({
    moduleBank: gas,
    responses: badResponses,
    locale: 'sat',
    moduleCompleted: true,
  });

  assert.equal(result.scorePct, 0);
  assert.equal(result.passed, false);
  assert.equal(result.certificateEligible, false);
  assert.equal(result.incorrectCount, 5);
  assert.deepEqual(
    result.weakAreas.sort(),
    ['hazard_recognition', 'ppe_selection', 'procedure_sequencing'],
  );
  for (const qr of result.questionResults) {
    assert.equal(qr.isCorrect, false);
    assert.ok(qr.explanation && qr.explanation.length > 0);
  }
});
