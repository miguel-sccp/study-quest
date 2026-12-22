import { describe, expect, it } from 'vitest';
import { canEnterFriendCode, cleanReferralCode, isReferralCode, parseReferralStatus, referralErrorText, referralShareText } from './referral';

describe('chame um amigo', () => {
  it('limpa o código digitado', () => {
    expect(cleanReferralCode(' abc-d2 3x ')).toBe('ABCD23X');
    expect(cleanReferralCode('')).toBe('');
  });
  it('aceita só o formato que o servidor cria', () => {
    expect(isReferralCode('abc-d23x')).toBe(true);
    expect(isReferralCode('ABCD23')).toBe(false); // curto
    expect(isReferralCode('ABCD230')).toBe(false); // 0 não existe
    expect(isReferralCode('ABCDO23')).toBe(false); // O não existe
    expect(isReferralCode('ABCDI23')).toBe(false); // I não existe
  });
  it('só deixa digitar o código de amigo na primeira semana e uma vez', () => {
    const now = new Date('2026-12-22T12:00:00Z');
    expect(canEnterFriendCode({ usedCode: false, canUseUntil: '2026-12-25T00:00:00Z' }, now)).toBe(true);
    expect(canEnterFriendCode({ usedCode: false, canUseUntil: '2026-12-20T00:00:00Z' }, now)).toBe(false);
    expect(canEnterFriendCode({ usedCode: true, canUseUntil: '2026-12-25T00:00:00Z' }, now)).toBe(false);
    expect(canEnterFriendCode({ usedCode: false, canUseUntil: null }, now)).toBe(false);
  });
  it('lê a resposta do servidor', () => {
    expect(parseReferralStatus({ code: 'ABCD23X', invited: 2, rewarded: 1, used_code: true, can_use_until: '2026-12-25T00:00:00+00:00', reward_days: 30 }))
      .toEqual({ code: 'ABCD23X', invited: 2, rewarded: 1, usedCode: true, canUseUntil: '2026-12-25T00:00:00+00:00', rewardDays: 30 });
    expect(parseReferralStatus(null)).toEqual({ code: '', invited: 0, rewarded: 0, usedCode: false, canUseUntil: null, rewardDays: 0 });
  });
  it('traduz os erros do servidor', () => {
    expect(referralErrorText('referral_own')).toMatch(/seu código/);
    expect(referralErrorText('referral_too_late')).toMatch(/primeira semana/);
    expect(referralErrorText('referral_not_found')).toMatch(/não encontrado/);
    expect(referralErrorText('referral_used')).toMatch(/já usou/);
  });
  it('o convite leva o código', () => {
    expect(referralShareText('ABCD23X')).toContain('ABCD23X');
  });
});
