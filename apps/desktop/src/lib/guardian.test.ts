import { describe, expect, it } from 'vitest';
import { guardianBlocks, guardianEmailError, maskEmail, parseGuardianRow } from './guardian';

describe('autorização do responsável (menores de 12)', () => {
  it('trava a conta enquanto falta resposta, e-mail ou autorização, e quando o responsável recusa', () => {
    for (const s of ['sem_resposta', 'sem_email', 'pendente', 'recusado'] as const) expect(guardianBlocks(s)).toBe(true);
    for (const s of ['nao_precisa', 'confirmado'] as const) expect(guardianBlocks(s)).toBe(false);
    // Sem resposta do servidor (sem internet ou versão antiga): não trava.
    expect(guardianBlocks(null)).toBe(false);
    expect(guardianBlocks(undefined)).toBe(false);
  });
  it('confere o e-mail do responsável', () => {
    expect(guardianEmailError('')).toMatch(/Escreva/);
    expect(guardianEmailError('mae@')).toMatch(/Confira/);
    expect(guardianEmailError('mae@gmail')).toMatch(/Confira/);
    expect(guardianEmailError(' Mae@Gmail.com ')).toBeNull();
    expect(guardianEmailError('eu@gmail.com', 'EU@gmail.com')).toMatch(/da sua conta/);
  });
  it('mostra só o começo do e-mail', () => {
    expect(maskEmail('mariana@gmail.com')).toBe('ma*****@gmail.com');
    expect(maskEmail('ab@x.com')).toBe('ab*@x.com');
    expect(maskEmail('sem-arroba')).toBe('sem-arroba');
  });
  it('lê a resposta do servidor e ignora o que não conhece', () => {
    expect(parseGuardianRow({ status: 'pendente', guardian_email: 'm@x.com', last_sent_at: '2026-12-23T10:00:00Z' }))
      .toEqual({ status: 'pendente', email: 'm@x.com', lastSentAt: '2026-12-23T10:00:00Z' });
    expect(parseGuardianRow({ status: 'outra coisa' })).toBeNull();
    expect(parseGuardianRow(null)).toBeNull();
  });
});
