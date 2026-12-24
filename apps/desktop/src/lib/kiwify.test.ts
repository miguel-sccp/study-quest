import { describe, expect, it } from 'vitest';
import { accessUntil, planOf } from '../../../../supabase/functions/kiwify/plan';

// Regras do webhook da Kiwify (supabase/functions/kiwify): qual plano libera e até quando.
const DAY = 86_400_000;
const NOW = Date.parse('2026-12-24T12:00:00Z');
const hook = { planOf, accessUntil };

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
