// Study Quest — autorização do responsável (contas de menores de 12 anos, LGPD art. 14, §1º).
// O app manda o e-mail do responsável com o login da criança. Este servidor grava o pedido (guardian_prepare,
// com limite de envios) e pede ao login do Supabase para mandar um e-mail ao responsável:
//   * e-mail ainda sem conta: convite (modelo "Invite user" do Supabase);
//   * e-mail que já tem conta: link de entrada (modelo "Magic Link").
// O link leva à página responsavel.html do site, onde o responsável vê o que o app guarda e autoriza ou não.
// Nada além do e-mail do responsável é gravado aqui.
//
// No painel do Supabase (uma vez):
//   Authentication → URL Configuration → Redirect URLs: adicionar o endereço de SQ_GUARDIAN_URL (com * no fim).
//   Authentication → Email Templates → "Invite user" e "Magic Link": texto em português (docs/privacidade-pendencias.md).
// Segredo opcional: SQ_GUARDIAN_URL (padrão: a página do site no GitHub Pages).

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const PAGE = Deno.env.get('SQ_GUARDIAN_URL') || 'https://miguel-sccp.github.io/study-quest-releases/responsavel.html';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (status: number, code: string, message: string) => reply(status, { code, message });
const admin = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' };

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: admin, body: JSON.stringify(args) });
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

export function validGuardianEmail(e: string): boolean {
  return e.length >= 6 && e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
}

/** Manda o e-mail: convite para quem não tem conta; link de entrada para quem já tem. */
async function sendMail(email: string, child: string): Promise<boolean> {
  const redirect = encodeURIComponent(`${PAGE}?filho=${child}`);
  const inv = await fetch(`${SUPABASE_URL}/auth/v1/invite?redirect_to=${redirect}`, {
    method: 'POST', headers: admin, body: JSON.stringify({ email, data: { responsavel: true } }),
  });
  if (inv.ok) return true;
  const body = await inv.text();
  if (inv.status !== 422 && !/already|exists|registered/i.test(body)) {
    console.error('responsavel: convite', inv.status, body.slice(0, 200));
    return false;
  }
  const otp = await fetch(`${SUPABASE_URL}/auth/v1/otp?redirect_to=${redirect}`, {
    method: 'POST', headers: admin, body: JSON.stringify({ email, create_user: false }),
  });
  if (!otp.ok) console.error('responsavel: link', otp.status, (await otp.text()).slice(0, 200));
  return otp.ok;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (request.method !== 'POST') return fail(405, 'bad_request', 'Use POST.');

  const auth = request.headers.get('Authorization') ?? '';
  const userId = auth.startsWith('Bearer ') ? await currentUser(auth) : null;
  if (!userId) return fail(401, 'login', 'Entre na sua conta de novo.');

  let email = '';
  try {
    const b = await request.json();
    email = typeof b?.email === 'string' ? b.email.trim().toLowerCase() : '';
  } catch { /* fica vazio */ }
  if (!validGuardianEmail(email)) return fail(400, 'email', 'Confira o e-mail do seu responsável.');

  try {
    const r = await rpc('guardian_prepare', { p_user: userId, p_email: email });
    if (r === 'mesmo_email') return fail(400, 'mesmo_email', 'Esse é o e-mail da sua conta. Use o e-mail de um dos seus pais ou responsável.');
    if (r === 'limite') return fail(429, 'limite', 'Já mandamos o e-mail há pouco. Espere alguns minutos (até 5 envios por dia).');
    if (r === 'ja_confirmado' || r === 'nao_precisa') return reply(200, { ok: true, status: r });
    if (!(await sendMail(email, userId))) return fail(502, 'envio', 'Não conseguimos mandar o e-mail agora. Tente de novo mais tarde.');
    return reply(200, { ok: true, status: 'pendente' });
  } catch (e) {
    console.error('responsavel:', (e as Error).message);
    return fail(500, 'server', 'O servidor não conseguiu mandar o pedido agora. Tente de novo.');
  }
});
