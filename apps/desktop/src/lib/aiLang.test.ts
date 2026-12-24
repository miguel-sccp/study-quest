import { afterEach, describe, expect, it } from 'vitest';
import { inUserLang } from './aiLang';
import { setDictForTests } from './i18n';

afterEach(() => setDictForTests('pt', {}));
const req = { system: 'Explique em português do Brasil.', messages: [{ role: 'user' as const, content: 'oi' }], maxTokens: 100 };

describe('IA no idioma escolhido', () => {
  it('em português o pedido não muda', () => {
    expect(inUserLang(req)).toBe(req);
  });

  it('em inglês e espanhol pede o texto no idioma, no fim das instruções, sem mexer no resto', () => {
    setDictForTests('en', {});
    const en = inUserLang(req, 'Só o campo message.');
    expect(en.system!.startsWith(req.system)).toBe(true);
    expect(en.system).toContain('em English');
    expect(en.system).toContain('formato do JSON');
    expect(en.system!.endsWith('Só o campo message.')).toBe(true);
    expect(en.messages).toBe(req.messages);
    expect(req.system).toBe('Explique em português do Brasil.');
    setDictForTests('es', {});
    expect(inUserLang({ ...req, system: undefined }).system).toContain('em español');
  });
});
