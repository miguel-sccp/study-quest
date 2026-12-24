import { beforeAll, describe, expect, it } from 'vitest';

// Testa o webhook da Kiwify (supabase/functions/kiwify), que roda no Deno: aqui o Deno é de mentira.
// O caminho fica numa variável para o typecheck do app não entrar no código do Deno.
type Hook = {
  planOf: (e: Record<string, unknown>) => 'premium' | 'professor';
  accessUntil: (e: Record<string, unknown>, now?: number) => number;
};
const WEBHOOK = '../../../../supabase/functions/kiwify/index.ts';
const DAY = 86_400_000;
const NOW = Date.parse('2026-12-24T12:00:00Z');
let hook: Hook;

beforeAll(async () => {
  (globalThis as Record<string, unknown>).Deno = { env: { get: () => 'teste' }, serve: () => undefined };
  hook = (await import(/* @vite-ignore */ WEBHOOK)) as Hook;
});

const compra = (produto: string, plano: string, frequency: string, next?: string) => ({
  Product: { product_name: produto },
  Subscription: { plan: { name: plano, frequency }, ...(next ? { next_payment: next } : {}) },
});

describe('webhook da Kiwify: planos', () => {
  it('Professor anual vira plano professor', () => {
    expect(hook.planOf(compra('Study Quest Professor (anual)', 'Anual', 'yearly'))).toBe('professor');
    expect(hook.planOf(compra('Study Quest professor anual', 'Plano anual', 'annually'))).toBe('professor');
  });

  it('Professor mensal e Premium continuam como antes', () => {
    expect(hook.planOf(compra('Study Quest Professor (mensal)', 'Mensal', 'monthly'))).toBe('professor');
    expect(hook.planOf(compra('Study Quest Premium (anual)', 'Anual', 'yearly'))).toBe('premium');
    expect(hook.planOf(compra('Study Quest Premium (mensal)', 'Mensal', 'monthly'))).toBe('premium');
  });

  it('anual vale até a próxima cobrança, mais 3 dias de folga', () => {
    const e = compra('Study Quest Professor (anual)', 'Anual', 'yearly', '2027-12-24T12:00:00Z');
    expect(hook.accessUntil(e, NOW)).toBe(Date.parse('2027-12-24T12:00:00Z') + 3 * DAY);
  });

  it('sem data da próxima cobrança, anual vale 1 ano e mensal 1 mês', () => {
    expect(hook.accessUntil(compra('Study Quest Professor (anual)', 'Anual', 'yearly'), NOW)).toBe(NOW + 369 * DAY);
    expect(hook.accessUntil(compra('Study Quest Professor (mensal)', 'Mensal', 'monthly'), NOW)).toBe(NOW + 34 * DAY);
  });
});
