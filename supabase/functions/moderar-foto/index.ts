// Study Quest — moderação de foto de perfil por IA.
// O app chama esta função logo depois de enviar a foto. Ela baixa a foto da própria pessoa (bucket privado "fotos"),
// pergunta a um modelo que lê imagem (no Groq) se ela segue as regras de verdict.ts e grava: aprovada, ou recusada quando
// é imprópria ou a resposta vem estranha. A decisão é só da IA, ninguém precisa moderar à mão.
// Se a IA falhar ou faltar a chave, a foto continua pendente (escondida), o erro fica gravado e o app tenta de novo.
//
// Segredos (Painel → Edge Functions → Secrets):
//   GROQ_MODERACAO_KEY   obrigatório: uma chave do Groq só para a moderação (console.groq.com → API Keys)
//   SQ_MODERACAO_MODEL   opcional (padrão qwen/qwen3.8-27b; precisa ler imagem e responder em JSON)

import { PHOTO_POLICY, verdictToStatus } from './verdict.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const MODEL = Deno.env.get('SQ_MODERACAO_MODEL') || 'qwen/qwen3.8-27b';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });


function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status}`);
  return r.json();
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  // GET: só diz se a chave da moderação está cadastrada (nunca mostra a chave).
  if (request.method === 'GET') return json({ configured: !!Deno.env.get('GROQ_MODERACAO_KEY'), model: MODEL });
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  // Quem está pedindo: só modera a foto da própria conta.
  const auth = request.headers.get('Authorization') ?? '';
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: auth } });
  if (!who.ok) return json({ error: 'Entre na sua conta.' }, 401);
  const userId = String((await who.json()).id ?? '');
  if (!userId) return json({ error: 'Entre na sua conta.' }, 401);

  const key = Deno.env.get('GROQ_MODERACAO_KEY');
  if (!key) {
    console.error('moderar-foto: falta o segredo GROQ_MODERACAO_KEY');
    await rpc('ai_review_photo', { p_user: userId, p_status: 'pendente', p_verdict: 'erro: falta GROQ_MODERACAO_KEY' }).catch(() => undefined);
    return json({ status: 'pendente', error: 'Falta o segredo GROQ_MODERACAO_KEY.' }, 503);
  }

  // Versão do arquivo antes de baixar: a decisão só vale para esta foto, não para outra enviada no meio.
  const version = await rpc('photo_file_version', { p_user: userId });
  // A versão no endereço evita que a cópia guardada da foto anterior venha no lugar desta.
  const file = await fetch(`${SUPABASE_URL}/storage/v1/object/fotos/${userId}/foto.jpg?v=${encodeURIComponent(String(version))}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  if (!file.ok) return json({ status: 'pendente', error: 'Foto não encontrada.' }, 404);
  const img = new Uint8Array(await file.arrayBuffer());

  let verdict = '';
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0,
        max_completion_tokens: 200,
        reasoning_effort: 'none',
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: PHOTO_POLICY }, {
          role: 'user',
          content: [
            { type: 'text', text: 'Foto de perfil para moderar. Responda em JSON.' },
            { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64(img)}` } },
          ],
        }],
      }),
    });
    if (!r.ok) throw new Error(`groq ${r.status}: ${(await r.text()).slice(0, 120)}`);
    verdict = String((await r.json()).choices?.[0]?.message?.content ?? '');
  } catch (err) {
    console.error('moderar-foto', err);
    await rpc('ai_review_photo', { p_user: userId, p_status: 'pendente', p_verdict: `erro: ${String(err).slice(0, 150)}` }).catch(() => undefined);
    return json({ status: 'pendente', error: 'A IA de moderação não respondeu. A foto fica escondida por enquanto.' }, 502);
  }

  const status = verdictToStatus(verdict);
  const saved = await rpc('ai_review_photo_file', { p_user: userId, p_status: status, p_verdict: verdict, p_version: version });
  return json({ status: saved ?? status });
});
