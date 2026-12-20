import { describe, expect, it } from 'vitest';
import { cleanPremiumCode, redeemResult } from './premium';

describe('código de presente do Premium', () => {
  it('aceita o código com ou sem traço e em minúsculas', () => {
    expect(cleanPremiumCode('abcd-efgh-2345')).toBe('ABCDEFGH2345');
    expect(cleanPremiumCode(' ABCD EFGH 2345 ')).toBe('ABCDEFGH2345');
  });

  it('devolve o plano quando o servidor ativa', () => {
    expect(redeemResult({ ok: true, plan: 'premium', until: '2027-12-20T00:00:00Z' })).toEqual({ plan: 'premium', until: '2027-12-20T00:00:00Z' });
  });

  it('mostra a mensagem certa para cada erro', () => {
    expect(() => redeemResult({ ok: false, erro: 'nao_encontrado' })).toThrow('Código não encontrado');
    expect(() => redeemResult({ ok: false, erro: 'usado' })).toThrow('já foi usado');
    expect(() => redeemResult({ ok: false, erro: 'limite' })).toThrow('Muitas tentativas');
    expect(() => redeemResult({ ok: false, erro: 'login' })).toThrow('Entre na sua conta');
    expect(() => redeemResult(null)).toThrow('Não foi possível ativar');
  });
});
