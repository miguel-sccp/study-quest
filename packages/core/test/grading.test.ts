import { describe, expect, it } from 'vitest';
import { grade, parseNumber, normalizeText, type Question } from '../src';

const base = {
  id: 'q', lessonId: null, unitId: 'u', conceptIds: ['c'], difficulty: 3 as const, prompt: 'p',
  explanation: '', hints: [], variantGroup: null, sourceRefs: [], origin: 'manual' as const, validated: true,
};

describe('parseNumber', () => {
  it.each([
    ['3,14', 3.14], ['3.14', 3.14], ['1.234,5', 1234.5], ['1,234.5', 1234.5], ['-3/4', -0.75],
    ['2,5e3', 2500], ['2,5 × 10^3', 2500], ['2.5x10⁻³', 0.0025], ['50%', 0.5], ['9,8 m/s²', 9.8],
    [' 42 ', 42], ['−7', -7], ['1.234', 1234],
  ])('%s → %s', (input, expected) => {
    expect(parseNumber(input)).toBeCloseTo(expected as number, 9);
  });
  it.each(['abc', '', '1/0', 'x2'])('rejects %s', (input) => expect(parseNumber(input)).toBeNull());
});

describe('normalizeText', () => {
  it('ignores case, accents, articles and edge punctuation', () => {
    expect(normalizeText('  A Mitocôndria. ')).toBe('mitocondria');
  });
});

describe('grade', () => {
  it('multiple choice, single answer', () => {
    const q: Question = { ...base, type: 'multiple_choice', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B', feedback: 'B confunde X com Y' }], correctOptionIds: ['a'] };
    expect(grade(q, { type: 'multiple_choice', optionIds: ['a'] }).correct).toBe(true);
    const wrong = grade(q, { type: 'multiple_choice', optionIds: ['b'] });
    expect(wrong.correct).toBe(false);
    expect(wrong.feedback).toContain('B confunde X com Y');
  });
  it('multiple choice, several answers gives partial credit and penalises wrong picks', () => {
    const q: Question = { ...base, type: 'multiple_choice', options: ['a', 'b', 'c', 'd'].map((id) => ({ id, text: id })), correctOptionIds: ['a', 'b'] };
    expect(grade(q, { type: 'multiple_choice', optionIds: ['a'] }).score).toBe(0.5);
    expect(grade(q, { type: 'multiple_choice', optionIds: ['a', 'c'] }).score).toBe(0);
    expect(grade(q, { type: 'multiple_choice', optionIds: ['a', 'b'] }).correct).toBe(true);
  });
  it('short answer accepts accents-free and small typos but not wrong numbers', () => {
    const q: Question = { ...base, type: 'short_answer', accepted: ['fotossíntese'] };
    expect(grade(q, { type: 'short_answer', text: 'Fotossintese' }).correct).toBe(true);
    const typo = grade(q, { type: 'short_answer', text: 'fotosintese' });
    expect(typo.correct).toBe(true);
    expect(typo.feedback[0]).toMatch(/grafia/);
    expect(grade(q, { type: 'short_answer', text: 'respiração' }).correct).toBe(false);
    const n: Question = { ...base, type: 'short_answer', accepted: ['ano 1500'] };
    expect(grade(n, { type: 'short_answer', text: 'ano 1501' }).correct).toBe(false);
  });
  it('short answer with required keywords', () => {
    const q: Question = { ...base, type: 'short_answer', accepted: ['x'], requiredKeywords: ['luz', 'clorofila'] };
    expect(grade(q, { type: 'short_answer', text: 'usa luz e clorofila' }).correct).toBe(true);
    const r = grade(q, { type: 'short_answer', text: 'usa a luz' });
    expect(r.score).toBe(0.5);
    expect(r.feedback[0]).toMatch(/clorofila/);
  });
  it('numeric with tolerance, pt-BR comma and sign hints', () => {
    const q: Question = { ...base, type: 'numeric', answer: 9.81, tolerance: 0.01 };
    expect(grade(q, { type: 'numeric', text: '9,81' }).correct).toBe(true);
    expect(grade(q, { type: 'numeric', text: '9,8' }).correct).toBe(true);
    expect(grade(q, { type: 'numeric', text: '-9,81' }).feedback[0]).toMatch(/sinal/);
    expect(grade(q, { type: 'numeric', text: '98,1' }).feedback[0]).toMatch(/ordem de grandeza/);
    expect(grade(q, { type: 'numeric', text: 'nove' }).correct).toBe(false);
  });
  it('numeric accepts both readings of ambiguous 1.234', () => {
    const q: Question = { ...base, type: 'numeric', answer: 1.234 };
    expect(grade(q, { type: 'numeric', text: '1.234' }).correct).toBe(true);
  });
  it('fill blank', () => {
    const q: Question = { ...base, type: 'fill_blank', template: '{{0}} e {{1}}', blanks: [{ accepted: ['água'] }, { accepted: ['sal', 'NaCl'] }] };
    expect(grade(q, { type: 'fill_blank', values: ['agua', 'nacl'] }).correct).toBe(true);
    expect(grade(q, { type: 'fill_blank', values: ['agua', 'açúcar'] }).score).toBe(0.5);
  });
  it('ordering gives partial credit by relative order', () => {
    const q: Question = { ...base, type: 'ordering', items: ['a', 'b', 'c', 'd'].map((id) => ({ id, text: id })) };
    expect(grade(q, { type: 'ordering', itemIds: ['a', 'b', 'c', 'd'] }).correct).toBe(true);
    const r = grade(q, { type: 'ordering', itemIds: ['a', 'b', 'd', 'c'] });
    expect(r.correct).toBe(false);
    expect(r.score).toBeCloseTo(2 / 3);
  });
  it('matching, find error, true/false, essay', () => {
    const m: Question = { ...base, type: 'matching', pairs: [{ left: 'H2O', right: 'água' }, { left: 'NaCl', right: 'sal' }] };
    expect(grade(m, { type: 'matching', rightForLeft: ['água', 'sal'] }).correct).toBe(true);
    expect(grade(m, { type: 'matching', rightForLeft: ['sal', 'água'] }).score).toBe(0);
    const f: Question = { ...base, type: 'find_error', steps: ['a', 'b', 'c'], wrongStepIndex: 1, correction: 'x' };
    expect(grade(f, { type: 'find_error', stepIndex: 1 }).correct).toBe(true);
    const t: Question = { ...base, type: 'true_false', answer: false };
    expect(grade(t, { type: 'true_false', value: false }).correct).toBe(true);
    const e: Question = { ...base, type: 'essay', modelAnswer: 'm', rubric: [] };
    expect(grade(e, { type: 'essay', text: 'abc' }).needsReview).toBe(true);
    expect(grade(e, { type: 'essay', text: 'abc', selfScore: 0.8 }).correct).toBe(true);
  });
  it('rejects mismatched answer types', () => {
    const t: Question = { ...base, type: 'true_false', answer: false };
    expect(() => grade(t, { type: 'numeric', text: '1' })).toThrow();
  });
});
