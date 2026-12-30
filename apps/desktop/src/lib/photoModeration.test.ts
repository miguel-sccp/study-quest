import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { refusalReason } from './photo';
import { PHOTO_POLICY, verdictToStatus, withRetry } from '../../../../supabase/functions/moderar-foto/verdict';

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
  it('todo motivo que a IA pode dar tem um texto para a pessoa, menos "outro"', () => {
    const words = /destas palavras: (.+)$/.exec(PHOTO_POLICY)![1]!.split(', ');
    expect(words).toContain('nudez');
    for (const w of words) expect(refusalReason(`{"decisao":"recusar","motivo":"${w}"}`) !== null, w).toBe(w !== 'outro');
    for (const bad of [null, '', 'erro: groq 500', '{"motivo":"constructor"}', '{"decisao":"recusar"}']) expect(refusalReason(bad)).toBeNull();
  });
  it('IA fora do ar: tenta mais duas vezes; erro que não adianta repetir para na hora', async () => {
    let n = 0;
    const flaky = async () => { if (++n < 3) throw new Error('rede'); return 'ok'; };
    expect(await withRetry(flaky, [1, 1], async () => undefined)).toBe('ok');
    n = 0;
    await expect(withRetry(async () => { n++; throw new Error('rede'); }, [1, 1], async () => undefined)).rejects.toThrow('rede');
    expect(n).toBe(3);
    n = 0;
    await expect(withRetry(async () => { n++; throw Object.assign(new Error('chave'), { retry: false }); }, [1, 1], async () => undefined)).rejects.toThrow('chave');
    expect(n).toBe(1);
  });
  it('o app deixa carregar a foto do servidor (img-src com o Supabase) no site e no app instalado', () => {
    const html = readFileSync(new URL('index.html', root), 'utf8');
    const meta = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
    const tauri = JSON.parse(readFileSync(new URL('src-tauri/tauri.conf.json', root), 'utf8')) as { app: { security: { csp: string } } };
    expect(imgSrc(meta)).toContain(supabaseHost);
    expect(imgSrc(tauri.app.security.csp)).toContain(supabaseHost);
  });
});
