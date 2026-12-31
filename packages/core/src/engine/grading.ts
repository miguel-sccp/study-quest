import type { Answer, GradeResult, Question } from '../domain/types';
import { hasKeyword, matchAnswer, nameFits, pureNumber, readablePowers, splitAssignment, unifySymbols } from './answerText';
import { alsoCorrect, sameList } from './options';
import { parseNumber } from './text';

/** Lacunas seguidas que são parcelas soltas da mesma soma: "NADP⁺ + {{0}} + {{1}} → NADPH" → [[0, 1]]. */
function sumGroups(template: string): number[][] {
  const out: number[][] = [];
  for (const m of template.matchAll(/\{\{\d+\}\}(?:\s*\+\s*\{\{\d+\}\})+/g)) {
    const before = template.slice(0, m.index);
    const after = template.slice(m.index + m[0].length);
    // Com número, letra ou sinal de vezes colado, cada lacuna tem o seu lugar.
    if (!/(?:^|[+=→⇌(:;.$]|->|\\(?:long)?rightarrow|\\to)\s*$/.test(before)) continue;
    if (!/^\s*(?:$|[+=→⇌);.$]|->|\\(?:long)?rightarrow|\\to)/.test(after)) continue;
    const ids = [...m[0].matchAll(/\{\{(\d+)\}\}/g)].map((x) => Number(x[1]));
    if (ids.length <= 4) out.push(ids);
  }
  return out;
}

const permutations = <T>(xs: T[]): T[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));

/** As respostas na ordem do gabarito, quando o aluno só trocou a ordem das parcelas de uma soma. */
function inSumOrder(q: Extract<Question, { type: 'fill_blank' }>, given: string[], context: string): string[] {
  if (/respectiv|\bordem\b|primeir/i.test(context)) return given;
  const values = [...given];
  for (const ids of sumGroups(q.template)) {
    const fits = (order: number[]) => ids.every((id, k) => matchAnswer(given[order[k]!] ?? '', q.blanks[id]?.accepted ?? [], { caseSensitive: q.caseSensitive, context }).match !== 'none');
    const order = permutations(ids).find(fits);
    if (order) ids.forEach((id, k) => (values[id] = given[order[k]!] ?? ''));
  }
  return values;
}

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
        const picked = chosen.size === 1 ? q.options.findIndex((o) => chosen.has(o.id)) : -1;
        const right = q.options.findIndex((o) => correct.has(o.id));
        // Alternativa de mesmo valor escrita de outro jeito: o erro é da questão, não do aluno.
        if (picked >= 0 && right >= 0 && alsoCorrect(`${q.context ?? ''} ${q.prompt}`, q.options.map((o) => o.text), [right], picked))
          return { correct: true, score: 1, feedback: ['Sua alternativa também está certa: vale o mesmo que a esperada.'] };
        const ok = picked >= 0 && picked === right;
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
      const retryFeedback: string[] = [];
      const context = `${q.prompt} ${q.template}`;
      let points = 0;
      const values = inSumOrder(q, ans.values, context);
      q.blanks.forEach((b, i) => {
        const r = matchAnswer(values[i] ?? '', b.accepted, { caseSensitive: q.caseSensitive, context });
        if (r.match === 'none') {
          feedback.push(`Lacuna ${i + 1}: esperado "${readablePowers(b.accepted[0] ?? '')}".`);
          if (q.blanks.length > 1) retryFeedback.push(`Confira a lacuna ${i + 1}.`);
          return;
        }
        points += 1;
        if (r.match === 'typo') {
          const note = `Lacuna ${i + 1}: aceita, mas a grafia correta é "${readablePowers(r.expected ?? '')}".`;
          feedback.push(note);
          retryFeedback.push(note);
        }
      });
      const score = q.blanks.length ? points / q.blanks.length : 0;
      return { correct: score === 1, score, feedback, retryFeedback };
    }
    case 'short_answer': {
      const ans = a as Extract<Answer, { type: 'short_answer' }>;
      const r = matchAnswer(ans.text, q.accepted, { caseSensitive: q.caseSensitive, context: `${q.context ?? ''} ${q.prompt}` });
      if (r.match === 'exact') return { correct: true, score: 1, feedback: [] };
      if (r.match === 'typo')
        return { correct: true, score: 1, feedback: [`Correto! Atenção à grafia: "${r.expected}".`] };
      // Palavras-chave servem para resposta em frase; se a resposta é um número, só o número certo vale.
      if (q.requiredKeywords?.length && !pureNumber(splitAssignment(q.accepted[0] ?? '')?.value ?? q.accepted[0] ?? '')) {
        const missing = q.requiredKeywords.filter((k) => !hasKeyword(ans.text, k));
        if (missing.length === 0) return { correct: true, score: 1, feedback: [] };
        const score = 1 - missing.length / q.requiredKeywords.length;
        return {
          correct: false,
          score: Math.round(score * 100) / 100,
          feedback: [`Faltou mencionar: ${missing.join(', ')}.`],
          retryFeedback: [score > 0 ? 'Você está no caminho, mas falta uma ideia importante na resposta.' : 'Ainda falta a ideia principal da resposta.'],
        };
      }
      return { correct: false, score: 0, feedback: [] };
    }
    case 'numeric': {
      const ans = a as Extract<Answer, { type: 'numeric' }>;
      const candidates = numberCandidates(ans.text, q.prompt);
      if (!candidates.length)
        return { correct: false, score: 0, feedback: ['Não entendi o número digitado. Use, por exemplo, 3,5 ou 7/2.'] };
      const tol = numericTolerance(q);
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
        const given = ans.rightForLeft[i] ?? '';
        if (given === p.right || (given && sameList(given, p.right))) hits++;
        else feedback.push(`"${p.left}" corresponde a "${p.right}".`);
      });
      const score = q.pairs.length ? hits / q.pairs.length : 0;
      return { correct: score === 1, score, feedback, retryFeedback: score === 1 ? [] : [`${hits} de ${q.pairs.length} pares estão certos.`] };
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

/** Folga máxima da correção numérica, em parte da resposta: a IA às vezes manda uma folga maior que o próprio valor. */
const MAX_AI_SLACK = 0.05;

/**
 * Quanto a resposta pode se afastar da certa. Tudo é proporcional ao tamanho da resposta: com um mínimo
 * fixo, qualquer número passava quando a resposta era 3,97 × 10⁻¹⁹.
 */
export function numericTolerance(q: Extract<Question, { type: 'numeric' }>): number {
  const size = Math.abs(q.answer);
  if (size === 0) return Math.max(q.tolerance ?? 0, 1e-9);
  const declared = Math.max(q.tolerance ?? 0, size * (q.relTolerance ?? 0));
  const given = q.origin === 'ai' ? Math.min(declared, size * MAX_AI_SLACK) : declared;
  // Número muito pequeno é sempre arredondado (4,0 × 10⁻¹⁹ por 3,97 × 10⁻¹⁹): sem folga declarada, aceita 1%.
  return Math.max(given, size * (declared === 0 && size < 1e-3 ? 0.01 : 1e-9));
}

/** Accepts both readings of ambiguous inputs such as "1.234" (pt-BR thousands vs. decimal point). */
function numberCandidates(raw: string, context: string): number[] {
  const out: number[] = [];
  // "c = -8" ou "x = 2,5": vale o número, se a letra é a da pergunta.
  const named = splitAssignment(raw);
  const text = named && nameFits(named.name, context) ? named.value : unifySymbols(raw);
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
      return q.blanks.map((b) => readablePowers(b.accepted[0] ?? '')).join(' / ');
    case 'short_answer':
      return readablePowers(q.accepted[0] ?? '');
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
