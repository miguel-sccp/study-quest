import { describe, expect, it, beforeEach } from 'vitest';
import { REST_AFTER_MS, restAllowed, restDelay, restRemaining } from './rest';

describe('tela de descanso', () => {
  beforeEach(() => { try { localStorage.removeItem('sq-descanso-ms'); } catch { /* sem DOM */ } });

  it('abre só fora de lição, exercício, revisão, simulado, ENEM e redação', () => {
    for (const p of ['/', '/biblioteca', '/turmas', '/social', '/perfil', '/configuracoes', '/trilha/abc', '/provas', '/ranking'])
      expect(restAllowed(p), p).toBe(true);
    for (const p of ['/licao/1', '/praticar/rapido', '/revisar', '/simulado/x', '/enem', '/redacao'])
      expect(restAllowed(p), p).toBe(false);
  });

  it('espera 1 minuto e fica desligada nos testes automáticos', () => {
    expect(REST_AFTER_MS).toBe(60_000);
    expect(restDelay(false)).toBe(60_000);
    expect(restDelay(true)).toBeNull();
  });

  it('conta o tempo desde a última mexida', () => {
    expect(restRemaining(1000, 1000, 60_000)).toBe(60_000);
    expect(restRemaining(1000, 31_000, 60_000)).toBe(30_000);
    expect(restRemaining(1000, 61_000, 60_000)).toBe(0);
    expect(restRemaining(1000, 99_000, 60_000)).toBe(0);
  });
});
