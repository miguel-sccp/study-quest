import { afterEach, describe, expect, it, vi } from 'vitest';
import { openSaleSite, PREMIUM_SITE_URL } from './premium';

// No iPhone (Safari e app na tela de início), janela nova aberta pelo app não abre.
describe('botão de assinar no navegador', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('abre a página de planos na mesma aba, sem window.open', async () => {
    const assign = vi.fn();
    const open = vi.fn();
    vi.stubGlobal('window', { location: { assign }, open });
    await openSaleSite();
    expect(assign).toHaveBeenCalledWith(PREMIUM_SITE_URL);
    expect(open).not.toHaveBeenCalled();
    expect(PREMIUM_SITE_URL).toMatch(/#planos$/);
  });
});
