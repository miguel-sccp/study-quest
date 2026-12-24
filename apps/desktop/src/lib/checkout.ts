import { PRICES } from './prices';
import { t, tk } from './i18n';
/**
 * Checkout de teste do Premium (enquanto a venda pela Kiwify não está ligada).
 * Só confere o FORMATO do que a pessoa digitou, aqui no aparelho. Nada disto é salvo, registrado
 * ou enviado a servidor nenhum: ao confirmar, a tela apaga os campos e só pede ao servidor o Premium da conta.
 */

export type PayMethod = 'credito' | 'debito' | 'pix' | 'paypal';

export interface CheckoutForm {
  phone: string;
  cpf: string;
  method: PayMethod;
  cardNumber: string;
  cardName: string;
  cardExpiry: string; // MM/AA
  cardCvv: string;
}

export const EMPTY_CHECKOUT: CheckoutForm = { phone: '', cpf: '', method: 'credito', cardNumber: '', cardName: '', cardExpiry: '', cardCvv: '' };

/** Dados de exemplo para testar sem digitar nada real (cartão de teste 4242…, CPF de exemplo com dígitos válidos). */
export const SAMPLE_CHECKOUT: Omit<CheckoutForm, 'method'> = {
  phone: '(11) 91234-5678',
  cpf: '529.982.247-25',
  cardNumber: '4242 4242 4242 4242',
  cardName: 'TESTE STUDY QUEST',
  cardExpiry: '12/30',
  cardCvv: '123',
};

/** Rótulos marcados com tk(): na tela, t(plan.label). */
export const PLANS = {
  mensal: { label: tk('Premium mensal'), price: PRICES.premium.month },
  anual: { label: tk('Premium anual'), price: PRICES.premium.year ?? PRICES.premium.month * 12 },
} as const;
export type PlanKey = keyof typeof PLANS;
export const TEACHER_PLANS = {
  mensal: { label: tk('Professor mensal'), price: PRICES.professor.month },
  ...(PRICES.professor.year ? { anual: { label: tk('Professor anual'), price: PRICES.professor.year } } : {}),
} as Record<string, { label: string; price: number }>;

export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const digits = (s: string) => s.replace(/\D/g, '');

export function isValidCpf(input: string): boolean {
  const d = digits(input);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (const len of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const check = ((sum * 10) % 11) % 10;
    if (check !== Number(d[len])) return false;
  }
  return true;
}

/** Algoritmo de Luhn: o mesmo teste de formato que qualquer checkout faz no número do cartão. */
export function isValidCardNumber(input: string): boolean {
  const d = digits(input);
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

export function isValidExpiry(input: string, now = new Date()): boolean {
  const m = /^(\d{2})\/(\d{2})$/.exec(input.trim());
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}

export const isValidPhone = (input: string) => /^\d{10,11}$/.test(digits(input));

const needsCard = (m: PayMethod) => m === 'credito' || m === 'debito';

/** Erros por campo (vazio = pode confirmar). */
export function checkoutErrors(f: CheckoutForm, now = new Date()): Partial<Record<keyof CheckoutForm, string>> {
  const e: Partial<Record<keyof CheckoutForm, string>> = {};
  if (!isValidPhone(f.phone)) e.phone = t('Telefone com DDD, só números.');
  if (!isValidCpf(f.cpf)) e.cpf = t('CPF inválido.');
  if (needsCard(f.method)) {
    if (!isValidCardNumber(f.cardNumber)) e.cardNumber = t('Número do cartão inválido.');
    if (f.cardName.trim().length < 3) e.cardName = t('Nome como está no cartão.');
    if (!isValidExpiry(f.cardExpiry, now)) e.cardExpiry = t('Validade no formato MM/AA.');
    if (!/^\d{3,4}$/.test(f.cardCvv)) e.cardCvv = t('3 ou 4 números.');
  }
  return e;
}

export const cardRequired = needsCard;

/**
 * Bandeira do cartão pelo começo do número (como os checkouts fazem). Só olha o prefixo, aqui no aparelho.
 * Elo e Hipercard vêm antes de Visa e Discover porque alguns prefixos deles começam igual.
 */
export type CardBrand = 'elo' | 'hipercard' | 'amex' | 'diners' | 'mastercard' | 'visa' | 'discover';
export const BRAND_LABEL: Record<CardBrand, string> = {
  elo: 'Elo', hipercard: 'Hipercard', amex: 'American Express', diners: 'Diners Club', mastercard: 'Mastercard', visa: 'Visa', discover: 'Discover',
};

const ELO_RANGES: [number, number][] = [
  [401178, 401179], [431274, 431274], [438935, 438935], [451416, 451416], [457393, 457393], [457631, 457632],
  [504175, 504175], [506699, 506778], [509000, 509999], [627780, 627780], [636297, 636297], [636368, 636368],
  [650031, 650033], [650035, 650051], [650405, 650439], [650485, 650538], [650541, 650598], [650700, 650718],
  [650720, 650727], [650901, 650978], [651652, 651679], [655000, 655019], [655021, 655058],
];

export function cardBrand(input: string): CardBrand | null {
  const d = input.replace(/\D/g, '');
  if (!d) return null;
  if (d.length >= 6) {
    const six = Number(d.slice(0, 6));
    if (ELO_RANGES.some(([a, b]) => six >= a && six <= b)) return 'elo';
    if (d.startsWith('606282')) return 'hipercard';
  }
  if (d.startsWith('3841')) return 'hipercard';
  if (/^3[47]/.test(d)) return 'amex';
  if (/^3(0[0-5]|[68])/.test(d)) return 'diners';
  if (/^5[1-5]/.test(d)) return 'mastercard';
  if (d.length >= 4) {
    const four = Number(d.slice(0, 4));
    if (four >= 2221 && four <= 2720) return 'mastercard';
  }
  if (d.startsWith('4')) return 'visa';
  if (/^(6011|65|64[4-9])/.test(d)) return 'discover';
  return null;
}
