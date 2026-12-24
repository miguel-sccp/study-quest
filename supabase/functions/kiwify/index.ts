// Study Quest — webhook da Kiwify.
// Quando alguém compra (ou renova) o Premium na Kiwify, a Kiwify chama esta função e o Premium é liberado
// no e-mail usado na compra. A pessoa só precisa entrar no app com o MESMO e-mail.
//
// Segredos (Painel → Edge Functions → Secrets):
//   KIWIFY_TOKEN   obrigatório: o mesmo "token" cadastrado no webhook da Kiwify (texto longo e aleatório)
//
// Na Kiwify: Apps → Webhooks → Criar webhook
//   URL: https://<projeto>.supabase.co/functions/v1/kiwify
//   Eventos: Compra aprovada, Assinatura renovada, Reembolso, Chargeback, Assinatura cancelada, Assinatura atrasada
//
// Plano: produto com "professor" no nome vira plano 'professor'; o resto vira 'premium'.

import { accessUntil, planOf, type Json } from './plan.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const ok = (body: unknown = { ok: true }, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`);
}

/** HMAC-SHA1 (hex) do corpo cru, com o token como chave: é assim que a Kiwify assina (?signature=). */
export async function kiwifySignature(token: string, raw: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(token), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, raw));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return ok({ error: 'Use POST.' }, 405);
  const token = Deno.env.get('KIWIFY_TOKEN');
  if (!token) return ok({ error: 'Falta o segredo KIWIFY_TOKEN.' }, 503);

  const raw = new Uint8Array(await request.arrayBuffer());
  const got = (new URL(request.url).searchParams.get('signature') ?? '').toLowerCase();
  if (!sameText(await kiwifySignature(token, raw), got)) return ok({ error: 'Assinatura inválida.' }, 401);

  let e: Json;
  try {
    e = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return ok({ error: 'JSON inválido.' }, 400);
  }
  const event = String(e.webhook_event_type ?? '');
  const status = String(e.order_status ?? '');
  const email = String(e.Customer?.email ?? e.customer?.email ?? '').trim().toLowerCase();
  const ref = String(e.subscription_id ?? e.order_id ?? '') || null;
  if (!email) {
    console.log('kiwify: evento sem e-mail', event, ref);
    return ok({ ignored: 'sem e-mail' });
  }

  try {
    if ((event === 'order_approved' || event === 'subscription_renewed') && status === 'paid') {
      const until = new Date(accessUntil(e)).toISOString();
      await rpc('premium_grant', { p_email: email, p_until: until, p_plan: planOf(e), p_source: 'kiwify', p_ref: ref });
      return ok({ granted: true, until });
    }
    if (event === 'order_refunded' || event === 'chargeback' || status === 'refunded' || status === 'chargedback') {
      await rpc('premium_revoke', { p_email: email, p_ref: ref });
      return ok({ revoked: true });
    }
    // Cancelada ou atrasada: o acesso já pago continua até a data gravada e depois acaba sozinho.
    return ok({ ignored: event || status });
  } catch (err) {
    console.error(err);
    return ok({ error: 'Falha ao gravar o Premium.' }, 500); // a Kiwify tenta de novo
  }
});
