// Study Quest — frases do gatinho do Início.
// Uma lista curta de frases fofas sobre estudo, gerada pela IA uma vez por dia e idioma e guardada na
// tabela cat_phrases. O pedido do app não leva nada do aluno, a IA recebe só o texto fixo abaixo e
// ninguém gasta o próprio limite diário de IA. Se a IA falhar, devolve lista vazia e o app usa as frases fixas.
// Segredo usado: GROQ_API_KEY (o mesmo da função "ia").

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const MODEL = Deno.env.get('SQ_MODEL') || 'openai/gpt-oss-120b';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const LANGS = { pt: 'português do Brasil', en: 'English', es: 'español' } as const;
type Lang = keyof typeof LANGS;

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const db = (path: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
  ...init,
  headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
});

/** Só frases curtas e simples: sem links, arrobas, hashtags, números de telefone ou quebras de linha. */
export function cleanPhrases(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const x of list) {
    if (typeof x !== 'string') continue;
    const s = x.replace(/\s+/g, ' ').trim();
    if (s.length < 6 || s.length > 70) continue;
    if (/https?:|www\.|[@#<>{}\[\]\\]|\d{3,}/i.test(s)) continue;
    if (!out.includes(s)) out.push(s);
  }
  return out.slice(0, 24);
}

function prompt(lang: Lang) {
  return [
    `Write 20 short, cute lines in ${LANGS[lang]} that a friendly cartoon cat says to a student inside a study app.`,
    'The students may be children or teenagers, so keep every line kind, positive and safe for all ages.',
    'Topics: encouragement to study, taking breaks, drinking water, curiosity, small study tips, cat jokes (naps, yarn, purring).',
    'Rules: at most 60 characters each; no names, no links, no emojis, no questions about personal information, no romance, no scary or sad topics, no brands.',
    'Answer only with JSON: {"phrases": ["...", "..."]}',
  ].join('\n');
}

async function generate(lang: Lang): Promise<string[]> {
  const key = Deno.env.get('GROQ_API_KEY');
  if (!key) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, messages: [{ role: 'user', content: prompt(lang) }], max_tokens: 1500, temperature: 0.9, response_format: { type: 'json_object' } }),
      signal: ctrl.signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    const text = String(data?.choices?.[0]?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '');
    return cleanPhrases(JSON.parse(text)?.phrases);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (request.method !== 'POST') return reply({ phrases: [] }, 405);
  const body = await request.json().catch(() => ({}));
  const lang: Lang = body?.lang === 'en' || body?.lang === 'es' ? body.lang : 'pt';
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

  const saved = await db(`cat_phrases?select=phrases&day=eq.${day}&lang=eq.${lang}`).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  if (Array.isArray(saved) && saved[0]?.phrases) return reply({ phrases: cleanPhrases(saved[0].phrases), day });

  const phrases = await generate(lang);
  if (phrases.length >= 5) {
    // Duas pessoas ao mesmo tempo: fica a primeira lista gravada.
    await db('cat_phrases', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ day, lang, phrases }) }).catch(() => {});
  }
  return reply({ phrases, day });
});
