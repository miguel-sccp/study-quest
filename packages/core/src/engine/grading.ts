import type { Answer, GradeResult, Question } from '../domain/types';
import { matchText, normalizeText, parseNumber } from './text';

/**
 * Deterministic, offline grading of every objective question type.
 * Essays are graded by self-assessment (or by the AI tutor when available).
 */
export function grade(q: Question, a: Answer): GradeResult {
  if (q.type !== a.type) throw new Error(`Answer type ${a.type} does not match question type ${q.type}`);
  switch (q.type) {
    case 'multiple_choice': {
      const ans = a as Extract<Answer, { type: 'multiple_choice' }>;
      const chosen = new Set(ans.optionIds);
      const correct = new Set(q.correctOptionIds);
      const feedback = q.options.filter((o) => chosen.has(o.id) && o.feedback).map((o) => o.feedback!);
      if (correct.size === 1) {
        const ok = chosen.size === 1 && correct.has([...chosen][0]!);
        return { correct: ok, score: ok ? 1 : 0, feedback };
      }
      // Multiple correct options: partial credit, penalising wrong picks.
      let hits = 0;
      let wrong = 0;
      for (const id of chosen) (correct.has(id) ? hits++ : wrong++);
      const score = Math.max(0, (hits - wrong) / correct.size);
      return { correct: hits === correct.size && wrong === 0, score, feedback };
    }
    case 'true_false': {
      const ans = a as Extract<Answer, { type: 'true_false' }>;
      const ok = ans.value === q.answer;
      return { correct: ok, score: ok ? 1 : 0, feedback: [] };
    }
    case 'fill_blank': {
      const ans = a as Extract<Answer, { type: 'fill_blank' }>;
      const feedback: string[] = [];
      let points = 0;
      q.blanks.forEach((b, i) => {
        const r = matchText(ans.values[i] ?? '', b.accepted, q.caseSensitive);
        if (r.match === 'exact') points += 1;
        else if (r.match === 'typo') {
          points += 1;
          feedback.push(`Lacuna ${i + 1}: aceita, mas a grafia correta é "${r.expected}".`);
        } else feedback.push(`Lacuna ${i + 1}: esperado "${b.accepted[0]}".`);
      });
      const score = q.blanks.length ? points / q.blanks.length : 0;
      return { correct: score === 1, score, feedback };
    }
    case 'short_answer': {
      const ans = a as Extract<Answer, { type: 'short_answer' }>;
      const r = matchText(ans.text, q.accepted, q.caseSensitive);
      if (r.match === 'exact') return { correct: true, score: 1, feedback: [] };
      if (r.match === 'typo')
        return { correct: true, score: 1, feedback: [`Correto! Atenção à grafia: "${r.expected}".`] };
      if (q.requiredKeywords?.length) {
        const g = normalizeText(ans.text);
        const missing = q.requiredKeywords.filter((k) => !g.includes(normalizeText(k)));
        if (missing.length === 0) return { correct: true, score: 1, feedback: [] };
        const score = 1 - missing.length / q.requiredKeywords.length;
        return {
          correct: false,
          score: Math.round(score * 100) / 100,
          feedback: [`Faltou mencionar: ${missing.join(', ')}.`],
        };
      }
      return { correct: false, score: 0, feedback: [] };
    }
    case 'numeric': {
      const ans = a as Extract<Answer, { type: 'numeric' }>;
      const candidates = numberCandidates(ans.text);
      if (!candidates.length)
        return { correct: false, score: 0, feedback: ['Não entendi o número digitado. Use, por exemplo, 3,5 ou 7/2.'] };
      const tol = Math.max(q.tolerance ?? 0, Math.abs(q.answer) * (q.relTolerance ?? 0), 1e-9);
      const ok = candidates.some((v) => Math.abs(v - q.answer) <= tol);
      const feedback: string[] = [];
      if (!ok) {
        const v = candidates[0]!;
        if (q.answer !== 0 && Math.abs(-v - q.answer) <= tol) feedback.push('Confira o sinal do resultado.');
        else if (q.answer !== 0) {
          const ratio = v / q.answer;
          const mag = Math.log10(Math.abs(ratio));
          if (Number.isFinite(mag) && Math.abs(mag - Math.round(mag)) < 1e-6 && Math.round(mag) !== 0)
            feedback.push('O valor está na ordem de grandeza errada — confira conversões de unidade ou vírgulas.');
        }
      }
      return { correct: ok, score: ok ? 1 : 0, feedback };
    }
    case 'ordering': {
      const ans = a as Extract<Answer, { type: 'ordering' }>;
      const expected = q.items.map((i) => i.id);
      const ok = expected.length === ans.itemIds.length && expected.every((id, i) => ans.itemIds[i] === id);
      if (ok) return { correct: true, score: 1, feedback: [] };
      // Partial credit = longest increasing subsequence of positions (items in correct relative order).
      const pos = ans.itemIds.map((id) => expected.indexOf(id)).filter((p) => p >= 0);
      const lis = longestIncreasing(pos);
      const score = expected.length > 1 ? Math.max(0, (lis - 1) / (expected.length - 1)) : 0;
      return {
        correct: false,
        score: Math.round(score * 100) / 100,
        feedback: [`${lis} de ${expected.length} itens estão na ordem relativa correta.`],
      };
    }
    case 'matching': {
      const ans = a as Extract<Answer, { type: 'matching' }>;
      let hits = 0;
      const feedback: string[] = [];
      q.pairs.forEach((p, i) => {
        if ((ans.rightForLeft[i] ?? '') === p.right) hits++;
        else feedback.push(`"${p.left}" corresponde a "${p.right}".`);
      });
      const score = q.pairs.length ? hits / q.pairs.length : 0;
      return { correct: score === 1, score, feedback };
    }
    case 'find_error': {
      const ans = a as Extract<Answer, { type: 'find_error' }>;
      const ok = ans.stepIndex === q.wrongStepIndex;
      return {
        correct: ok,
        score: ok ? 1 : 0,
        feedback: ok ? [] : [`O erro está no passo ${q.wrongStepIndex + 1}.`],
      };
    }
    case 'essay': {
      const ans = a as Extract<Answer, { type: 'essay' }>;
      if (ans.selfScore === undefined) return { correct: false, score: 0, feedback: [], needsReview: true };
      const s = Math.min(1, Math.max(0, ans.selfScore));
      return { correct: s >= 0.7, score: s, feedback: [] };
    }
  }
}

/** Accepts both readings of ambiguous inputs such as "1.234" (pt-BR thousands vs. decimal point). */
function numberCandidates(text: string): number[] {
  const out: number[] = [];
  const v = parseNumber(text);
  if (v !== null) out.push(v);
  const t = text.trim();
  if (/^[-+]?\d{1,3}\.\d{3}$/.test(t)) out.push(Number(t));
  return out;
}

function longestIncreasing(xs: number[]): number {
  const tails: number[] = [];
  for (const x of xs) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid]! < x) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = x;
  }
  return tails.length;
}

/** Returns a human-readable rendering of the expected answer (used in feedback screens). */
export function expectedAnswerText(q: Question): string {
  switch (q.type) {
    case 'multiple_choice':
      return q.options.filter((o) => q.correctOptionIds.includes(o.id)).map((o) => o.text).join('; ');
    case 'true_false':
      return q.answer ? 'Verdadeiro' : 'Falso';
    case 'fill_blank':
      return q.blanks.map((b) => b.accepted[0]).join(' / ');
    case 'short_answer':
      return q.accepted[0] ?? '';
    case 'numeric':
      return `${String(q.answer).replace('.', ',')}${q.unit ? ' ' + q.unit : ''}`;
    case 'ordering':
      return q.items.map((i, n) => `${n + 1}. ${i.text}`).join('\n');
    case 'matching':
      return q.pairs.map((p) => `${p.left} → ${p.right}`).join('\n');
    case 'find_error':
      return `Passo ${q.wrongStepIndex + 1}: ${q.correction}`;
    case 'essay':
      return q.modelAnswer;
  }
}
