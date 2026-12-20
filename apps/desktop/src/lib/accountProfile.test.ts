import { describe, expect, it } from 'vitest';
import { accountName } from './accountProfile';

const session = (display_name?: unknown) => ({ user: { user_metadata: display_name === undefined ? {} : { display_name } } }) as never;

describe('nome da conta', () => {
  it('usa o nome da tabela de perfis primeiro', () => {
    expect(accountName('Miguel', session('Outro'))).toBe('Miguel');
  });
  it('sem perfil, usa o nome informado ao criar a conta', () => {
    expect(accountName('', session('Ana'))).toBe('Ana');
    expect(accountName(null, session('  Bia  '))).toBe('Bia');
  });
  it('sem nenhum nome, devolve vazio (aí o app pergunta)', () => {
    expect(accountName('', session())).toBe('');
    expect(accountName(null, null)).toBe('');
    expect(accountName(null, session(42))).toBe('');
  });
  it('corta em 40 letras, como o campo de nome', () => {
    expect(accountName('x'.repeat(60), null)).toHaveLength(40);
  });
});
