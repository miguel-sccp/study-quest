import { describe, expect, it } from 'vitest';
import { cardBrand, checkoutErrors, EMPTY_CHECKOUT, isValidCardNumber, isValidCpf, isValidExpiry, SAMPLE_CHECKOUT } from './checkout';

const NOW = new Date(2026, 11, 19);

describe('checkout de teste', () => {
  it('confere CPF pelos dígitos verificadores', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('529.982.247-24')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('123')).toBe(false);
  });

  it('confere o número do cartão com Luhn', () => {
    expect(isValidCardNumber('4242 4242 4242 4242')).toBe(true);
    expect(isValidCardNumber('4242 4242 4242 4241')).toBe(false);
    expect(isValidCardNumber('4242')).toBe(false);
  });

  it('recusa validade vencida ou mal escrita', () => {
    expect(isValidExpiry('12/26', NOW)).toBe(true);
    expect(isValidExpiry('11/26', NOW)).toBe(false);
    expect(isValidExpiry('13/30', NOW)).toBe(false);
    expect(isValidExpiry('1230', NOW)).toBe(false);
  });

  it('dados de exemplo passam no cartão e no Pix', () => {
    expect(checkoutErrors({ ...SAMPLE_CHECKOUT, method: 'credito' }, NOW)).toEqual({});
    expect(checkoutErrors({ ...SAMPLE_CHECKOUT, method: 'debito' }, NOW)).toEqual({});
    expect(checkoutErrors({ ...EMPTY_CHECKOUT, phone: SAMPLE_CHECKOUT.phone, cpf: SAMPLE_CHECKOUT.cpf, method: 'pix' }, NOW)).toEqual({});
  });

  it('Pix e PayPal não pedem cartão', () => {
    const e = checkoutErrors({ ...EMPTY_CHECKOUT, method: 'paypal' }, NOW);
    expect(Object.keys(e).sort()).toEqual(['cpf', 'phone']);
  });
});

describe('bandeira do cartão', () => {
  it('reconhece pelo começo do número', () => {
    expect(cardBrand('4242 4242')).toBe('visa');
    expect(cardBrand('5555 5555')).toBe('mastercard');
    expect(cardBrand('2223 0000')).toBe('mastercard');
    expect(cardBrand('3782 822463')).toBe('amex');
    expect(cardBrand('6062 8288')).toBe('hipercard');
    expect(cardBrand('3841 0000')).toBe('hipercard');
    expect(cardBrand('3600 0000')).toBe('diners');
    expect(cardBrand('6011 0000')).toBe('discover');
  });
  it('Elo antes de Visa e Discover', () => {
    expect(cardBrand('4011 7888')).toBe('elo');
    expect(cardBrand('5067 0000')).toBe('elo');
    expect(cardBrand('6504 0500')).toBe('elo');
  });
  it('sem número ou desconhecido', () => {
    expect(cardBrand('')).toBeNull();
    expect(cardBrand('9999')).toBeNull();
  });
});
