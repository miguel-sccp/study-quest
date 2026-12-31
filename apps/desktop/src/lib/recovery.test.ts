import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloudError, openRecovery, requestPasswordReset } from './cloud';
import { parseRecovery } from './recovery';

/** O servidor de login de mentira: guarda cada pedido e responde o que o teste mandar. */
type Call = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown>; auth: string };
let calls: Call[] = [];
let reply: (c: Call) => [number, unknown] = () => [200, {}];
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 })}.c2ln`;
const USER = { id: 'u1', aud: 'authenticated', email: 'ana@exemplo.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' };
const SESSION = { access_token: JWT, refresh_token: 'r1', token_type: 'bearer', expires_in: 3600, user: USER };

beforeEach(() => {
  calls = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    const c: Call = {
      method: init?.method ?? 'GET', path: url.pathname, query: url.searchParams,
      body: init?.body ? JSON.parse(String(init.body)) : {}, auth: new Headers(init?.headers).get('authorization') ?? '',
    };
    calls.push(c);
    const [status, body] = reply(c);
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  });
});
afterEach(() => { vi.unstubAllGlobals(); reply = () => [200, {}]; });

describe('link do e-mail de senha nova', () => {
  it('lê a sessão que o servidor de login põe depois do #', () => {
    expect(parseRecovery('?nova-senha=1', '#access_token=aaa&expires_in=3600&refresh_token=bbb&token_type=bearer&type=recovery'))
      .toEqual({ kind: 'session', accessToken: 'aaa', refreshToken: 'bbb' });
  });
  it('lê o código do modelo de e-mail em português (não gasta o link quando o antivírus abre)', () => {
    expect(parseRecovery('?nova-senha=1&token_hash=pkce_abc', '')).toEqual({ kind: 'token', tokenHash: 'pkce_abc' });
  });
  it('link vencido ou já usado', () => {
    const err = 'error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
    expect(parseRecovery(`?${err}&nova-senha=1`, `#${err}`)).toEqual({ kind: 'expired' });
  });
  it('fora do link de senha, o app abre normal', () => {
    expect(parseRecovery('', '#/turmas')).toBeNull();
    expect(parseRecovery('?nova-senha=1', '')).toBeNull();
    expect(parseRecovery('', '#access_token=aaa&refresh_token=bbb&type=signup')).toBeNull();
  });
});

describe('pedir e trocar a senha', () => {
  it('o pedido leva o e-mail e volta para o app na web, também no app instalado', async () => {
    await requestPasswordReset(' ana@exemplo.com ');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/auth/v1/recover', body: { email: 'ana@exemplo.com' } });
    expect(calls[0]!.query.get('redirect_to')).toBe('https://studyquestapp.com.br/app/?nova-senha=1');
  });

  it('troca a senha com a sessão do link e sai dela', async () => {
    reply = (c) => (c.path.endsWith('/logout') ? [204, null] : [200, USER]);
    const email = await openRecovery({ kind: 'session', accessToken: JWT, refreshToken: 'r1' }).save('senha-nova');
    expect(email).toBe('ana@exemplo.com');
    const put = calls.find((c) => c.method === 'PUT')!;
    expect(put).toMatchObject({ path: '/auth/v1/user', body: { password: 'senha-nova' }, auth: `Bearer ${JWT}` });
    const out = calls.at(-1)!;
    expect(out.path).toBe('/auth/v1/logout');
    expect(out.query.get('scope')).toBe('local');
  });

  it('se a senha for recusada, dá para tentar outra sem gastar o link de novo', async () => {
    let tries = 0;
    reply = (c) => {
      if (c.path.endsWith('/verify')) return [200, SESSION];
      if (c.method === 'PUT' && ++tries === 1) return [422, { code: 'same_password', message: 'New password should be different from the old password.' }];
      return c.path.endsWith('/logout') ? [204, null] : [200, USER];
    };
    const link = openRecovery({ kind: 'token', tokenHash: 'abc' });
    await expect(link.save('senha-velha')).rejects.toThrow('A senha nova precisa ser diferente da antiga.');
    await expect(link.save('senha-nova')).resolves.toBe('ana@exemplo.com');
    const verify = calls.filter((c) => c.path.endsWith('/verify'));
    expect(verify).toHaveLength(1);
    expect(verify[0]!.body).toMatchObject({ token_hash: 'abc', type: 'recovery' });
  });
});

describe('erros em português', () => {
  it.each([
    ['For security purposes, you can only request this after 37 seconds.', 'Você acabou de pedir um e-mail. Espere um minuto e tente de novo.'],
    ['email rate limit exceeded', 'Muitos e-mails foram pedidos agora. Tente de novo daqui a uma hora.'],
    ['Email address "a@b.com" cannot be used as it is not authorized', 'Não conseguimos mandar o e-mail agora. Tente de novo mais tarde.'],
    ['Error sending recovery email', 'Não conseguimos mandar o e-mail agora. Tente de novo mais tarde.'],
    ['Password is known to be weak and easy to guess, please choose a different one.', 'Essa senha é fácil de adivinhar. Escolha outra.'],
    ['Email link is invalid or has expired', 'Este link não vale mais. Peça outro.'],
    ['Auth session missing!', 'Este link não vale mais. Peça outro.'],
    ['Request rate limit reached', 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'],
  ])('%s', (msg, pt) => { expect(cloudError(new Error(msg)).message).toBe(pt); });
});
