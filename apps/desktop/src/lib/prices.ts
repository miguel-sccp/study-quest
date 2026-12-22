/**
 * Preços dos planos: troque SÓ AQUI no app (e em PRICE no apps/site/index.html, o site de venda).
 * O que se cobra de verdade é o que estiver no produto da Kiwify; isto é o que o app e o site mostram.
 * Professor anual (pacote de escola): ainda sem valor definido; null = não aparece.
 */
export const PRICES = {
  premium: { month: 19.9, year: 149 as number | null },
  professor: { month: 39.9, year: null as number | null },
} as const;

export const priceLabel = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
/** Quanto sai por mês no anual (para "a partir de ..."). */
export const perMonth = (year: number) => Math.round((year / 12) * 100) / 100;

/** Abre o checkout de teste do plano Professor (enquanto a venda não está ligada, não cobra nada). */
export function openTeacherCheckout() {
  window.location.hash = '#/premium/assinar?plano=professor';
}
