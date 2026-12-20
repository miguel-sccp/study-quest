import { describe, expect, it } from 'vitest';
import { CAT_BREEDS, breedFor, sleepyDefaultFur } from './catBreeds';

describe('raças do gatinho', () => {
  it('sem Premium fica sempre o padrão', () => {
    expect(breedFor('siames', false).id).toBe('padrao');
    expect(breedFor(null, false).id).toBe('padrao');
  });
  it('com Premium vale a raça escolhida, e uma raça desconhecida volta ao padrão', () => {
    expect(breedFor('siames', true).id).toBe('siames');
    expect(breedFor('frajola', true).id).toBe('frajola');
    expect(breedFor('dragao', true).id).toBe('padrao');
  });
  it('só o padrão é grátis, e toda raça tem nome, pelo e olho', () => {
    expect(CAT_BREEDS.filter((b) => !b.premium).map((b) => b.id)).toEqual(['padrao']);
    for (const b of CAT_BREEDS) expect(b.label && b.fur && b.eye).toBeTruthy();
  });
  it('o padrão dorme preto no escuro e branco no claro', () => {
    expect(sleepyDefaultFur('dark')).toBe('#2E2D3A');
    expect(sleepyDefaultFur('light')).toBe('#F4F1EC');
  });
});
