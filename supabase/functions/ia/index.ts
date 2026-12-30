// Study Quest — IA pronta.
// O app manda o pedido com o login da pessoa; este servidor confere a cota do dia, chama o Groq com a
// chave guardada como segredo (GROQ_API_KEY) e devolve só a resposta. O texto do pedido não é salvo.
//
// Segredos (Painel → Edge Functions → Secrets):
//   GROQ_API_KEY       obrigatório
//   SQ_MODEL           opcional (padrão openai/gpt-oss-120b)
//   SQ_FALLBACK_MODEL  opcional, usado quando o principal está no limite (padrão openai/gpt-oss-20b)
//   SQ_DAILY_REQUESTS  opcional, pedidos por dia no plano grátis (padrão 7)
//   SQ_DAILY_TOKENS    opcional, tokens por dia no plano grátis (padrão 60000)
//   SQ_PREMIUM_REQUESTS / SQ_PREMIUM_TOKENS      plano Premium (padrão 200 / 400000)
//   SQ_PROFESSOR_REQUESTS / SQ_PROFESSOR_TOKENS  plano Professor (padrão 400 / 800000)
//   SQ_PREMIUM_URL     opcional, site de venda mostrado quando o grátis acaba (padrão: o site do Premium)
//   SQ_VISION_MODEL    opcional, modelo que lê fotos (redação por foto). Padrão qwen/qwen3.8-27b
//
// Foto (redação por foto): o app manda "image" (data URL JPEG/PNG/WebP, até ~4 MB). A foto vai só para o
// Groq ler o texto e não é guardada.

import { fallbackMaxTokens, isBusy, promptTokens, refusedJson } from './limite.ts';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const MODEL = Deno.env.get('SQ_MODEL') || 'openai/gpt-oss-120b';
const FALLBACK = Deno.env.get('SQ_FALLBACK_MODEL') || 'openai/gpt-oss-20b';
const VISION_MODEL = Deno.env.get('SQ_VISION_MODEL') || 'qwen/qwen3.8-27b';
const MAX_IMAGE_CHARS = 5_500_000;
const env = (k: string, d: number) => Number(Deno.env.get(k) || d);
const LIMITS = {
  free: { req: env('SQ_DAILY_REQUESTS', 7), tok: env('SQ_DAILY_TOKENS', 60000) },
  premium: { req: env('SQ_PREMIUM_REQUESTS', 200), tok: env('SQ_PREMIUM_TOKENS', 400000) },
  professor: { req: env('SQ_PROFESSOR_REQUESTS', 400), tok: env('SQ_PROFESSOR_TOKENS', 800000) },
};
type Plan = keyof typeof LIMITS;
const PREMIUM_URL = Deno.env.get('SQ_PREMIUM_URL') || 'https://studyquestapp.com.br/#planos';
const MAX_CHARS = 60_000;
const MAX_OUT = 8_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
const fail = (status: number, code: string, message: string, extra: Record<string, unknown> = {}) => reply(status, { code, message, ...extra });

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

async function currentUser(auth: string): Promise<string | null> {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: ANON_KEY || SERVICE_KEY } });
  if (!r.ok) return null;
  const u = await r.json();
  return typeof u?.id === 'string' ? u.id : null;
}

interface Msg { role: 'user' | 'assistant'; content: string }
interface Req { system?: string; messages: Msg[]; maxTokens: number; temperature?: number; json?: boolean; image?: string }

function parseBody(b: unknown): Req | string {
  const x = b as Partial<Req>;
  if (!x || !Array.isArray(x.messages) || !x.messages.length || x.messages.length > 30) return 'Pedido inválido.';
  let chars = typeof x.system === 'string' ? x.system.length : 0;
  for (const m of x.messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') return 'Mensagem inválida.';
    chars += m.content.length;
  }
  if (chars > MAX_CHARS) return 'Texto grande demais para a IA do Study Quest. Divida a lição em partes menores.';
  const maxTokens = Math.min(Math.max(1, Math.floor(Number(x.maxTokens) || 0)), MAX_OUT);
  const temperature = typeof x.temperature === 'number' && x.temperature >= 0 && x.temperature <= 1.5 ? x.temperature : 0.4;
  let image: string | undefined;
  if (x.image !== undefined) {
    if (typeof x.image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.image)) return 'Foto inválida. Use JPG, PNG ou WebP.';
    if (x.image.length > MAX_IMAGE_CHARS) return 'Foto grande demais. Tente uma foto menor.';
    if (x.messages[x.messages.length - 1]?.role !== 'user') return 'Pedido inválido.';
    image = x.image;
  }
  return { system: typeof x.system === 'string' ? x.system : undefined, messages: x.messages, maxTokens, temperature, json: !!x.json, image };
}

async function callGroq(model: string, req: Req, key: string) {
  const msgs: { role: string; content: unknown }[] = req.messages.map((m) => ({ role: m.role, content: m.content }));
  if (req.image) {
    // A foto vai junto da última mensagem do aluno.
    const last = msgs[msgs.length - 1]!;
    last.content = [{ type: 'text', text: String(last.content) }, { type: 'image_url', image_url: { url: req.image } }];
  }
  const messages = [...(req.system ? [{ role: 'system', content: req.system }] : []), ...msgs];
  const body: Record<string, unknown> = { model, messages, max_tokens: req.maxTokens, temperature: req.temperature };
  if (req.json) body.response_format = { type: 'json_object' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 140_000);
  try {
    return await fetch(GROQ_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (request.method !== 'POST') return fail(405, 'bad_request', 'Use POST.');

  const key = Deno.env.get('GROQ_API_KEY');
  if (!key) return fail(503, 'server', 'A IA do Study Quest ainda não foi ligada no servidor (falta a chave).');

  const auth = request.headers.get('Authorization') ?? '';
  const userId = auth.startsWith('Bearer ') ? await currentUser(auth) : null;
  if (!userId) return fail(401, 'login', 'Entre na sua conta (menu Turmas) para usar a IA do Study Quest.');

  let parsed: Req | string;
  try {
    parsed = parseBody(await request.json());
  } catch {
    parsed = 'Pedido inválido.';
  }
  if (typeof parsed === 'string') return fail(400, 'bad_request', parsed);
  const req = parsed;

  // Plano da pessoa (Premium vem da Kiwify ou de um código). Se a tabela ainda não existe, vale o grátis.
  // Aluno na turma de um professor com plano Professor usa o limite do Premium (ai_plan_for).
  const plan: Plan = await rpc('ai_plan_for', { p_user: userId })
    .catch(() => rpc('premium_plan_for', { p_user: userId }))
    .then((p) => (p === 'premium' || p === 'professor' ? p : 'free'))
    .catch(() => 'free');
  const { req: MAX_REQ, tok: MAX_TOK } = LIMITS[plan];

  let quota: { ok: boolean; requests: number; tokens: number } | undefined;
  try {
    [quota] = await rpc('ai_reserve', { p_user: userId, p_max_requests: MAX_REQ, p_max_tokens: MAX_TOK });
  } catch (e) {
    console.error(e);
    return fail(503, 'server', 'O servidor da IA do Study Quest ainda não está pronto (falta rodar o SQL da cota).');
  }
  const usage = { requests: quota?.requests ?? 0, limit: MAX_REQ, plan };
  if (!quota?.ok) {
    const more = plan === 'free'
      ? ` Amanhã libera de novo. Para usar mais, assine o Premium em Configurações → Premium.`
      : ' Amanhã libera de novo.';
    return fail(429, 'quota', `Você usou a IA do Study Quest ${MAX_REQ} vezes hoje (ou chegou ao limite de texto do dia).${more}`, { usage, upgradeUrl: PREMIUM_URL || undefined });
  }

  let tokens = 0;
  let ok = false;
  try {
    const main = req.image ? VISION_MODEL : MODEL;
    let res = await callGroq(main, req, key);
    let model = main;
    // Limite do Groq no modelo principal: o modelo reserva tem uma cota separada (só para texto).
    const chars = (req.system?.length ?? 0) + req.messages.reduce((n, m) => n + m.content.length, 0);
    const room = fallbackMaxTokens(chars, req.maxTokens);
    if (!req.image && room !== null && (isBusy(res.status) || res.status === 503) && FALLBACK && FALLBACK !== MODEL) {
      console.log('ia: principal no limite', res.status, '- usando o reserva');
      await res.body?.cancel();
      res = await callGroq(FALLBACK, { ...req, maxTokens: room }, key);
      model = FALLBACK;
    }
    const data = await res.json().catch(() => null);
    const refused = res.ok ? null : refusedJson(data);
    if (refused !== null) {
      // O Groq não diz quanto gastou neste erro: conta por alto, para a cota do dia não ficar de graça.
      const out = Math.ceil(String(data?.error?.failed_generation ?? '').length / 3.5);
      tokens = promptTokens(chars) + out;
      console.error('groq', res.status, 'json_validate_failed', model, refused ? 'aproveitado' : 'cortado ou vazio');
      // 'invalid_response' faz o app pedir a lição mais uma vez sozinho.
      if (!refused) return fail(502, 'invalid_response', 'A resposta da IA veio em formato inválido.', { usage });
      ok = true;
      return reply(200, { text: refused, tokensIn: promptTokens(chars), tokensOut: out, model, usage });
    }
    if (!res.ok) {
      // Nem no reserva cabe: esperar não resolve, o texto é que tem que diminuir.
      const tooBig = res.status === 413 && room === null;
      const busy = isBusy(res.status) && !tooBig;
      const code = busy ? 'rate_limit' : res.status >= 500 ? 'server' : 'bad_request';
      const message = tooBig
        ? 'Texto grande demais para a IA do Study Quest. Divida a lição em partes menores.'
        : busy
          ? 'A IA do Study Quest está muito usada agora. Tente de novo em alguns minutos.'
          : res.status >= 500 ? 'A IA do Study Quest está com instabilidade. Tente de novo.' : 'A IA recusou o pedido.';
      console.error('groq', res.status, JSON.stringify(data?.error ?? data).slice(0, 300));
      return fail(busy ? 429 : 502, code, message, { usage });
    }
    tokens = Number(data?.usage?.prompt_tokens ?? 0) + Number(data?.usage?.completion_tokens ?? 0);
    const choice = data?.choices?.[0];
    if (choice?.finish_reason === 'length') {
      return fail(502, 'invalid_response', 'A resposta da IA foi cortada no meio (limite de tokens). Tente de novo.', { usage });
    }
    // Modelos que pensam em voz alta (<think>…</think>): só a resposta final vai para o app.
    const text = String(choice?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    if (!text.trim()) return fail(502, 'invalid_response', 'A IA devolveu uma resposta vazia. Tente de novo.', { usage });
    ok = true;
    return reply(200, {
      text,
      tokensIn: Number(data?.usage?.prompt_tokens ?? 0),
      tokensOut: Number(data?.usage?.completion_tokens ?? 0),
      model: String(data?.model ?? model),
      usage,
    });
  } catch (e) {
    const timeout = (e as Error)?.name === 'AbortError';
    return fail(timeout ? 504 : 502, timeout ? 'timeout' : 'network', timeout ? 'A IA demorou demais para responder.' : 'Falha ao falar com a IA.', { usage });
  } finally {
    // Pedido que falhou sem gastar nada não conta na cota.
    await rpc('ai_settle', { p_user: userId, p_tokens: tokens, p_refund: !ok && tokens === 0 }).catch((e) => console.error(e));
  }
});
