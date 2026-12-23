// Study Quest — terminalzinho: roda o código do aluno de verdade (Java, Python, C, C++, C#, PHP, SQL).
// O app manda o pedido com o login da pessoa; este servidor confere o limite do dia e repassa o código
// ao Wandbox (wandbox.org), um serviço gratuito e público que compila e roda programas isolados.
// O código não é guardado aqui nem salvo no Wandbox (save: false). JavaScript roda no próprio app.
//
// Segredos opcionais: SQ_CODE_RUNS_DAY (padrão 150 execuções por dia por conta).

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const WANDBOX = 'https://wandbox.org/api';
const MAX_RUNS = Number(Deno.env.get('SQ_CODE_RUNS_DAY') || 150);
const MAX_CODE = 20_000;
const MAX_INPUT = 5_000;
const MAX_OUT = 20_000;

/** Linguagem do app → nome da linguagem na lista do Wandbox. */
const LANGS: Record<string, string> = {
  python: 'Python', java: 'Java', c: 'C', cpp: 'C++', csharp: 'C#', php: 'PHP', sql: 'SQL',
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (status: number, code: string, message: string) => reply(status, { code, message });

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`);
  return r.json();
}

async function currentUser(auth: string): Promise<string | null> {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: ANON_KEY || SERVICE_KEY } });
  if (!r.ok) return null;
  const u = await r.json();
  return typeof u?.id === 'string' ? u.id : null;
}

interface WbCompiler { name: string; language: string; version?: string }
let compilers: { at: number; list: WbCompiler[] } | null = null;

/** Lista de compiladores do Wandbox, guardada por 6 horas. */
async function compilerFor(lang: string): Promise<string | null> {
  if (!compilers || Date.now() - compilers.at > 6 * 3600_000) {
    const r = await fetch(`${WANDBOX}/list.json`, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`list ${r.status}`);
    compilers = { at: Date.now(), list: await r.json() };
  }
  const want = LANGS[lang];
  const all = compilers.list.filter((c) => c.language === want);
  // Versão estável (sem "head"); em Python, o CPython 3.
  const stable = all.filter((c) => !/head|pypy|-2\.|^cpython-2/i.test(c.name));
  const pick = (lang === 'python' ? stable.filter((c) => /^cpython-3/.test(c.name)) : stable)[0] ?? stable[0] ?? all[0];
  return pick?.name ?? null;
}

function clip(s: unknown) {
  const t = typeof s === 'string' ? s : '';
  return t.length > MAX_OUT ? t.slice(0, MAX_OUT) + '\n… (saída cortada)' : t;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (request.method !== 'POST') return fail(405, 'bad_request', 'Use POST.');

  const auth = request.headers.get('Authorization') ?? '';
  const userId = auth.startsWith('Bearer ') ? await currentUser(auth) : null;
  if (!userId) return fail(401, 'login', 'Entre na sua conta para rodar código no terminalzinho.');
  if (await rpc('needs_guardian', { p_user: userId }).catch(() => false) === true) {
    return fail(403, 'responsavel', 'Falta seu responsável autorizar a sua conta. Veja o e-mail que mandamos para ele.');
  }

  let body: { linguagem?: unknown; codigo?: unknown; entrada?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'bad_request', 'Pedido inválido.');
  }
  const lang = typeof body.linguagem === 'string' ? body.linguagem : '';
  const code = typeof body.codigo === 'string' ? body.codigo : '';
  const input = typeof body.entrada === 'string' ? body.entrada : '';
  if (!LANGS[lang]) return fail(400, 'bad_request', 'Linguagem não suportada.');
  if (!code.trim()) return fail(400, 'bad_request', 'Escreva algum código para rodar.');
  if (code.length > MAX_CODE) return fail(400, 'bad_request', 'Código grande demais para o terminalzinho.');
  if (input.length > MAX_INPUT) return fail(400, 'bad_request', 'Entrada grande demais.');

  try {
    const q = await rpc('code_run_reserve', { p_user: userId, p_max: MAX_RUNS });
    if (!q?.ok) return fail(429, 'quota', `Você já rodou código ${MAX_RUNS} vezes hoje. Amanhã libera de novo.`);
  } catch (e) {
    console.error(e);
    return fail(503, 'server', 'O terminalzinho do servidor ainda não está pronto.');
  }

  try {
    const compiler = await compilerFor(lang);
    if (!compiler) return fail(503, 'server', `O serviço de execução está sem compilador de ${LANGS[lang]} agora.`);
    const r = await fetch(`${WANDBOX}/compile.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ compiler, code, stdin: input, save: false }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!r.ok) {
      console.error('wandbox', r.status, (await r.text()).slice(0, 300));
      return fail(502, 'server', 'O serviço que roda o código não respondeu direito. Tente de novo.');
    }
    const d = await r.json();
    const status = d?.status === undefined ? null : String(d.status);
    return reply(200, {
      compiler,
      output: clip(d?.program_output),
      programError: clip(d?.program_error),
      compilerError: clip(d?.compiler_error),
      status,
      signal: typeof d?.signal === 'string' ? d.signal : '',
    });
  } catch (e) {
    const timeout = (e as Error)?.name === 'TimeoutError' || (e as Error)?.name === 'AbortError';
    return fail(timeout ? 504 : 502, timeout ? 'timeout' : 'network', timeout ? 'O programa demorou demais para rodar.' : 'Não consegui falar com o serviço que roda o código.');
  }
});
