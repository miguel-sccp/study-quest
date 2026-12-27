import { describe, expect, it } from 'vitest';
import type { StudySession, XpEvent } from '@sq/core';
import { randomCatTrick, CAT_TRICKS } from './cat';
import {
  OTHER_ACTIVITIES, OTHER_QUESTIONS, addMonths, bestFireStreak, catProgress, daysLeftInMonth, groupMinutes, groupXp, monthGoalPace, monthMinutes,
  monthWeeks, weekSummary, xpByDay,
} from './homeDetails';

const xp = (amount: number, reason: XpEvent['reason'], refId: string | null, createdAt = '2026-12-26T12:00:00'): XpEvent => ({ id: Math.random().toString(), amount, reason, refId, createdAt });

describe('recorde da ofensiva', () => {
  it('conta a maior sequência e só zera no 3º dia sem estudar', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', /* 3 dias sem estudar */ '2026-12-09', '2026-12-10'];
    expect(bestFireStreak(days, '2026-12-10')).toBe(4);
  });
  it('sem estudo é 0', () => expect(bestFireStreak([], '2026-12-10')).toBe(0));
  it('dias de descanso não contam como falta', () => {
    // 2026-12-05 e 06 são sábado e domingo
    const days = ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11'];
    expect(bestFireStreak(days, '2026-12-11', new Set([0, 6]))).toBe(6);
  });
});

describe('calendário', () => {
  it('dezembro de 2026 começa numa terça e tem 31 dias', () => {
    const weeks = monthWeeks('2026-12');
    expect(weeks[0]!.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    weeks.forEach((w) => expect(w).toHaveLength(7));
  });
  it('anda pelos meses', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });
});

describe('minutos do mês', () => {
  it('lista os dias até hoje e diz quanto falta por dia', () => {
    const m = new Map([['2026-12-01', 30], ['2026-12-26', 12.4]]);
    const days = monthMinutes(m, '2026-12-26');
    expect(days).toHaveLength(26);
    expect(days.at(-1)).toEqual({ date: '2026-12-26', minutes: 12 });
    expect(daysLeftInMonth('2026-12-26')).toBe(6);
    expect(monthGoalPace(540, 600, '2026-12-26')).toEqual({ remaining: 60, perDay: 10 });
    expect(monthGoalPace(700, 600, '2026-12-26')).toEqual({ remaining: 0, perDay: 0 });
  });
});

describe('gatinho', () => {
  it('cor e dias até o gato de fogo', () => {
    expect(catProgress(0)).toMatchObject({ color: 'off', daysToFire: 30 });
    expect(catProgress(3)).toMatchObject({ color: 'light', daysToFire: 27 });
    expect(catProgress(18)).toMatchObject({ color: 'medium' });
    expect(catProgress(25)).toMatchObject({ color: 'strong', daysToFire: 5 });
    expect(catProgress(40)).toMatchObject({ color: 'fire', daysToFire: 0 });
  });
  it('sorteia uma das seis gracinhas', () => {
    expect(Object.keys(CAT_TRICKS)).toHaveLength(6);
    expect(randomCatTrick(() => 0)).toBe('peek');
    expect(randomCatTrick(() => 0.9999)).toBe('whip');
  });
});

describe('XP e minutos por lição', () => {
  it('junta o XP da lição e das questões dela', () => {
    const lessonOf = new Map([['L1', { id: 'L1', title: 'Frações' }], ['Q1', { id: 'L1', title: 'Frações' }]]);
    const rows = groupXp([xp(20, 'lesson_completed', 'L1'), xp(5, 'correct_answer', 'Q1'), xp(5, 'correct_answer', 'Qx'), xp(10, 'daily_goal', '2026-12-26')], lessonOf);
    expect(rows).toEqual([
      { key: 'l:L1', label: 'Frações', value: 25 },
      { key: 'r:Meta do dia', label: 'Meta do dia', value: 10 },
      { key: `r:${OTHER_QUESTIONS}`, label: OTHER_QUESTIONS, value: 5 },
    ]);
  });
  it('soma os minutos por lição, depois trilha, depois o resto', () => {
    const s = (lessonId: string | null, trackId: string | null, min: number): StudySession => ({ id: 'x', lessonId, trackId, startedAt: '2026-12-26T10:00:00', endedAt: null, activeMs: min * 60_000 });
    const rows = groupMinutes([s('L1', 'T1', 10), s('L1', 'T1', 5), s(null, 'T1', 7), s(null, null, 2)], { lessons: new Map([['L1', 'Frações']]), tracks: new Map([['T1', 'Matemática']]) });
    expect(rows.map((r) => [r.label, r.value])).toEqual([['Frações', 15], ['Matemática', 7], [OTHER_ACTIVITIES, 2]]);
  });
  it('XP e lições de cada dia da semana', () => {
    const week = xpByDay([xp(20, 'lesson_completed', 'L1', '2026-12-26T09:00:00'), xp(5, 'correct_answer', 'Q', '2026-12-25T09:00:00'), xp(9, 'correct_answer', 'Q', '2026-12-01T09:00:00')], '2026-12-26');
    expect(week).toHaveLength(7);
    expect(week.at(-1)).toEqual({ date: '2026-12-26', xp: 20, lessons: 1 });
    expect(week.at(-2)).toEqual({ date: '2026-12-25', xp: 5, lessons: 0 });
  });
});

describe('últimos 7 dias', () => {
  it('total, média, metas e comparação com a semana passada', () => {
    const m = new Map([['2026-12-26', 40], ['2026-12-24', 20], ['2026-12-15', 30]]);
    const w = weekSummary(m, '2026-12-26', 30);
    expect(w.total).toBe(60);
    expect(w.avg).toBe(9);
    expect(w.goalsMet).toBe(1);
    expect(w.prevTotal).toBe(30);
    expect(w.best?.date).toBe('2026-12-26');
    expect(w.studiedDays).toBe(2);
  });
});

describe('gatinho do Início com a raça', () => {
  it('raça padrão usa as cores da ofensiva; as outras usam as da raça', async () => {
    const { breedCatColors } = await import('./cat');
    const { CAT_BREEDS } = await import('./catBreeds');
    const get = (id: string) => CAT_BREEDS.find((b) => b.id === id)!;
    expect(breedCatColors(get('padrao'), 'dark')).toBeNull();
    const siames = breedCatColors(get('siames'), 'dark')!;
    expect(siames.fur).toBe(get('siames').fur);
    expect(siames.points).toBe(get('siames').points);
    // Gato preto no tema escuro: traço claro para não sumir no fundo.
    expect(breedCatColors(get('preto'), 'dark')!.line).toBe('#8b8f99');
    expect(breedCatColors(get('frajola'), 'light')!.belly).toBe(get('frajola').white);
  });
});

describe('falas do gatinho', () => {
  it('20 falas fixas e não repete a última', async () => {
    const { randomCatPhrase, FIXED_CAT_PHRASES } = await import('./catPhrases');
    expect(FIXED_CAT_PHRASES).toHaveLength(20);
    const first = randomCatPhrase(undefined, () => 0);
    expect(FIXED_CAT_PHRASES).toContain(first);
    expect(randomCatPhrase(first, () => 0)).not.toBe(first);
    // Cada raça paga tem 3 falas próprias, em rodízio.
    const { BREED_PHRASES, breedPhrase } = await import('./catPhrases');
    for (const l of Object.values(BREED_PHRASES)) expect(new Set(l).size).toBe(3);
    expect(breedPhrase('siames', 3)).toBe(breedPhrase('siames', 0));
    expect(breedPhrase('siames', 1)).not.toBe(breedPhrase('siames', 0));
  });
  it('o cochilo só vem sozinho, nunca no toque', async () => {
    const { randomCatTrick, randomIdleTrick, CAT_IDLE_TRICKS } = await import('./cat');
    for (let i = 0; i < 20; i++) expect(randomCatTrick(() => i / 20)).not.toBe('nap');
    expect(CAT_IDLE_TRICKS).not.toContain('jump');
    expect(randomIdleTrick(() => 0)).toBe('nap');
  });
});

describe('link para estudar pra prova', () => {
  it('leva matéria, tema, conteúdos e prova', async () => {
    const { studyLink } = await import('./studyLink');
    const u = new URL(studyLink({ subject: 'Biologia', topic: 'Prova de células', focus: 'Conteúdos: mitose.', examId: 'exm_1' }), 'http://x');
    expect(u.pathname).toBe('/estudar');
    expect(Object.fromEntries(u.searchParams)).toEqual({ materia: 'Biologia', tema: 'Prova de células', foco: 'Conteúdos: mitose.', prova: 'exm_1' });
  });
});
