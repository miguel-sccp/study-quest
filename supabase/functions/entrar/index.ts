// Study Quest — entrar com nome de usuário.
// O app manda o nome de usuário e a senha; este servidor acha o e-mail da conta (que nunca volta para o
// app) e faz o login no Supabase Auth. Devolve só a sessão. A senha não é salva nem aparece em log.
// Limite: 10 tentativas erradas por nome de usuário a cada 15 minutos.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const WRONG = { code: 'invalid_credentials', message: 'Usuário ou senha incorretos.' };

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { code: 'method', message: 'Use POST.' });
  let body: { usuario?: unknown; senha?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply(400, { code: 'bad_request', message: 'Pedido inválido.' });
  }
  const usuario = typeof body.usuario === 'string' ? body.usuario.trim().toLowerCase() : '';
  const senha = typeof body.senha === 'string' ? body.senha : '';
  if (!/^[a-z0-9_.]{3,20}$/.test(usuario) || senha.length < 6 || senha.length > 200) return reply(400, WRONG);

  try {
    const rows = (await rpc('email_for_login', { p_username: usuario })) as { email: string | null; status: string }[];
    const row = rows?.[0];
    if (row?.status === 'limite') {
      return reply(429, { code: 'too_many_attempts', message: 'Muitas tentativas erradas. Espere 15 minutos e tente de novo.' });
    }
    if (!row?.email) {
      await rpc('record_login_failure', { p_username: usuario });
      return reply(401, WRONG);
    }
    const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: ANON_KEY || SERVICE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: row.email, password: senha }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = String(data?.error_description ?? data?.msg ?? data?.message ?? '');
      if (/not confirmed/i.test(msg)) return reply(400, { code: 'email_not_confirmed', message: 'Confirme o e-mail da conta antes de entrar (veja a caixa de entrada e o spam).' });
      await rpc('record_login_failure', { p_username: usuario });
      return reply(401, WRONG);
    }
    return reply(200, { access_token: data.access_token, refresh_token: data.refresh_token });
  } catch (e) {
    console.error('entrar:', (e as Error).message);
    return reply(500, { code: 'server', message: 'O servidor não conseguiu fazer o login agora. Tente de novo.' });
  }
});
