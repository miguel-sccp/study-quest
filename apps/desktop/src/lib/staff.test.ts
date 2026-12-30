import { describe, expect, it } from 'vitest';
import { parseAccount, parseReport, planResult, questionSummary, staffError, TRIAGE } from './staff';

describe('dono e moderadores', () => {
  it('resultado da troca: plano novo ou grátis', () => {
    expect(planResult([{ plan: 'premium', until: '2126-01-01' }])).toBe('premium');
    expect(planResult([{ plan: null, until: null }])).toBe('gratis');
    expect(planResult([])).toBe('gratis');
    expect(planResult(null)).toBe('gratis');
  });

  it('erros do servidor viram frases', () => {
    expect(staffError({ message: 'not_moderator' }).message).toMatch(/moderadores/);
    expect(staffError({ message: 'not_owner' }).message).toMatch(/dono/);
    expect(staffError({ message: 'cant_remove_owner' }).message).toMatch(/dono/);
    expect(staffError({ message: 'Could not find the function public.set_my_plan in the schema cache' }).message).toMatch(/publicada/);
  });

  it('lê a conta buscada pelo dono', () => {
    const a = parseAccount({ user_id: 'u1', username: 'ana', display_name: null, email: 'ana@x.com', plan: null, until: null, source: null, moderator: true, owner: false });
    expect(a).toMatchObject({ userId: 'u1', username: 'ana', plan: null, moderator: true, owner: false });
  });

  it('fila da IA: triagem desconhecida vira "conferir"', () => {
    const r = parseReport({ id: '7', reason: 'Resposta errada', question: { prompt: 'Quanto é 2+2?', options: ['3', '4'] }, triage: 'outra' });
    expect(r.id).toBe(7);
    expect(r.triage).toBe('conferir');
    expect(TRIAGE[parseReport({ id: 1, triage: 'ia_resolveu' }).triage].label).toBe('IA resolveu');
  });

  it('resumo da questão em vários formatos', () => {
    expect(questionSummary({ prompt: 'P', options: [{ text: 'a' }, { text: 'b' }] })).toEqual({ prompt: 'P', options: ['a', 'b'] });
    expect(questionSummary({ text: 'ENEM', options: ['x', 'y'] })).toEqual({ prompt: 'ENEM', options: ['x', 'y'] });
    expect(questionSummary({})).toEqual({ prompt: '', options: [] });
  });
});
