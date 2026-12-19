import { describe, expect, it } from 'vitest';
import { categoryLabel, nicknameError, UFS } from './ranking';

describe('ranking', () => {
  it('tem os 27 estados', () => {
    expect(UFS).toHaveLength(27);
    expect(new Set(UFS).size).toBe(27);
  });
  it('apelido sem e-mail nem link', () => {
    expect(nicknameError('Mi')).toBeNull();
    expect(nicknameError('a')).not.toBeNull();
    expect(nicknameError('eu@gmail.com')).not.toBeNull();
    expect(nicknameError('www.site.com')).not.toBeNull();
  });
  it('nome da categoria', () => {
    expect(categoryLabel('matematica')).toBe('Matemática');
  });
});
