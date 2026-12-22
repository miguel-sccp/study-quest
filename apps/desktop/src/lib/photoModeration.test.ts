import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { verdictToStatus } from '../../../../supabase/functions/moderar-foto/verdict';

const root = new URL('../../', import.meta.url);
const supabaseHost = 'https://kajvgoomxwnlutcnzrnc.supabase.co';
const imgSrc = (csp: string) => (/img-src([^;]*)/.exec(csp)?.[1] ?? '').trim().split(/\s+/);

describe('foto de perfil decidida só pela IA', () => {
  it('"safe" aprova; "unsafe" ou resposta estranha recusa (nunca fica esperando alguém)', () => {
    expect(verdictToStatus('safe')).toBe('aprovada');
    expect(verdictToStatus(' Safe\n')).toBe('aprovada');
    expect(verdictToStatus('unsafe\nS12')).toBe('recusada');
    expect(verdictToStatus('não sei')).toBe('recusada');
    expect(verdictToStatus('')).toBe('recusada');
  });
  it('o app deixa carregar a foto do servidor (img-src com o Supabase) no site e no app instalado', () => {
    const html = readFileSync(new URL('index.html', root), 'utf8');
    const meta = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
    const tauri = JSON.parse(readFileSync(new URL('src-tauri/tauri.conf.json', root), 'utf8')) as { app: { security: { csp: string } } };
    expect(imgSrc(meta)).toContain(supabaseHost);
    expect(imgSrc(tauri.app.security.csp)).toContain(supabaseHost);
  });
});
