// Study Quest — conferência da assinatura dos webhooks da Kiwify (sem dependências; roda no Deno e no Node).
//
// Dois jeitos, porque a Kiwify tem os dois:
// 1. Novo: cabeçalhos x-kiwify-digital-signature (Ed25519, base64url sem "=") e x-kiwify-timestamp (ms).
//    Mensagem = "{caminho da URL}:POST:{corpo cru}:{timestamp}", assinada sobre o SHA-256 dela.
//    A chave pública (PEM) vem da API da Kiwify (GET /v1/webhooks-keys, a que tem is_active: true).
// 2. Antigo: ?signature= na URL, HMAC-SHA1 (hex) do corpo cru com o token do webhook.

export const MAX_SKEW_MS = 5 * 60_000;

const enc = new TextEncoder();

export function base64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function pemToDer(pem: string): Uint8Array {
  const body = pem.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '');
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

/** HMAC-SHA1 (hex) do corpo cru, com o token como chave. */
export async function kiwifySignature(token: string, raw: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(token), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, raw));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function verifyLegacy(token: string, raw: Uint8Array, signature: string): Promise<boolean> {
  return !!signature && sameText(await kiwifySignature(token, raw), signature.toLowerCase());
}

/**
 * Confere a assinatura Ed25519. `paths` são os caminhos possíveis da URL cadastrada
 * (no Supabase a função recebe "/kiwify", mas a URL cadastrada é "/functions/v1/kiwify").
 */
export async function verifyEd25519(p: {
  publicKeyPem: string; raw: Uint8Array; signature: string; timestamp: string; paths: string[]; now?: number;
}): Promise<boolean> {
  const ts = Number(p.timestamp);
  if (!p.signature || !Number.isFinite(ts) || Math.abs((p.now ?? Date.now()) - ts) > MAX_SKEW_MS) return false;
  let key: CryptoKey;
  let sig: Uint8Array;
  try {
    key = await crypto.subtle.importKey('spki', pemToDer(p.publicKeyPem), { name: 'Ed25519' }, false, ['verify']);
    sig = base64urlToBytes(p.signature);
  } catch {
    return false;
  }
  const body = new TextDecoder().decode(p.raw);
  for (const path of new Set(p.paths)) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`${path}:POST:${body}:${p.timestamp}`)));
    try {
      if (await crypto.subtle.verify({ name: 'Ed25519' }, key, sig, digest)) return true;
    } catch { /* tenta o próximo caminho */ }
  }
  return false;
}
