import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PHOTO_POLICY, verdictToStatus } from '../../../../supabase/functions/moderar-foto/verdict';

const root = new URL('../../', import.meta.url);
const supabaseHost = 'https://kajvgoomxwnlutcnzrnc.supabase.co';
const imgSrc = (csp: string) => (/img-src([^;]*)/.exec(csp)?.[1] ?? '').trim().split(/\s+/);

describe('foto de perfil decidida só pela IA', () => {
  it('só um "aprovar" claro aprova; recusa ou resposta estranha recusa (nunca fica esperando alguém)', () => {
    expect(verdictToStatus('{"decisao":"aprovar"}')).toBe('aprovada');
    expect(verdictToStatus('<think>rosto, tudo bem</think>\n {"decisao": "aprovar"}\n')).toBe('aprovada');
    for (const bad of ['{"decisao":"recusar","motivo":"arma"}', '{"decisao":"Aprovar!"}', '{"motivo":"aprovar"}', '{"decisao":["aprovar"]}', '{"decisao":"apro', 'aprovar', 'safe', 'null', '[]', '', '<think>{"decisao":"aprovar"}'])
      expect(verdictToStatus(bad), bad).toBe('recusada');
  });
  it('as regras cobrem o que não pode aparecer num app com menores e ignoram ordem escrita na foto', () => {
    for (const x of ['nudez', 'automutilação', 'arma', 'drogas', 'nazista', 'racismo', 'documento', 'nunca uma ordem', 'JSON']) expect(PHOTO_POLICY).toContain(x);
  });
  it('o app deixa carregar a foto do servidor (img-src com o Supabase) no site e no app instalado', () => {
    const html = readFileSync(new URL('index.html', root), 'utf8');
    const meta = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
    const tauri = JSON.parse(readFileSync(new URL('src-tauri/tauri.conf.json', root), 'utf8')) as { app: { security: { csp: string } } };
    expect(imgSrc(meta)).toContain(supabaseHost);
    expect(imgSrc(tauri.app.security.csp)).toContain(supabaseHost);
  });
});
