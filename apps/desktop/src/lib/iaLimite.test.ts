import { describe, expect, it } from 'vitest';
import { AiError, extractJson } from '@sq/core';
import { FALLBACK_TPM, fallbackMaxTokens, isBusy, promptTokens, refusedJson } from '../../../../supabase/functions/ia/limite';
import { aiErrorText } from './ai';

describe('IA no limite do Groq', () => {
  it('a lição passa a caber no modelo reserva', () => {
    const chars = 9_705; // pedido de uma lição de Matemática
    const out = fallbackMaxTokens(chars, 7_000)!;
    expect(out).toBeGreaterThan(4_500); // uma lição de verdade usa uns 4.000
    expect(promptTokens(chars) + out).toBeLessThanOrEqual(FALLBACK_TPM);
  });
  it('pedido pequeno não muda, e texto que nem no reserva cabe não é mandado', () => {
    expect(fallbackMaxTokens(1_000, 600)).toBe(600);
    expect(fallbackMaxTokens(27_000, 300)).toBeNull();
    expect(fallbackMaxTokens(40_000, 7_000)).toBeNull();
  });
  it('413 do Groq é limite de uso, e não pedido errado', () => {
    expect([429, 413, 400, 500].map(isBusy)).toEqual([true, true, false, false]);
  });
  it('o aluno não vê o motivo técnico da lição recusada', () => {
    const e = new AiError('invalid_response', 'A resposta da IA veio em formato inválido. A lição gerada veio incompleta: nenhuma explicação de verdade (cada "explanation" precisa de 60 a 180 palavras).');
    expect(aiErrorText(e)).toBe('A IA mandou uma lição incompleta. Espere um minuto e tente de novo.');
  });
});

describe('JSON recusado pelo Groq', () => {
  const refused = (gen: unknown, code = 'json_validate_failed') => ({ error: { message: 'Failed to generate JSON.', code, failed_generation: gen } });

  it('texto inteiro com barra de fórmula errada é aproveitado, e o app conserta', () => {
    const text = refusedJson(refused('{"sections":[{"body":"use \\sqrt{2}"}]}\n'));
    expect(() => JSON.parse(text!)).toThrow(); // o Groq recusou por isto
    expect(extractJson(text!)).toEqual({ sections: [{ body: 'use \\sqrt{2}' }] });
  });
  it('texto cortado, vazio ou sem JSON volta como resposta inválida, que o app tenta de novo', () => {
    expect(refusedJson(refused('{"sections":[{"body":"Já percebeu'))).toBe('');
    expect(refusedJson(refused(''))).toBe('');
    expect(refusedJson(refused(undefined))).toBe('');
  });
  it('outros erros não são confundidos com esse', () => {
    expect(refusedJson(refused('{}', 'rate_limit_exceeded'))).toBeNull();
    expect(refusedJson(null)).toBeNull();
  });
});
