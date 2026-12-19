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

export const PLANS = {
  mensal: { label: 'Premium mensal', price: 9.9 },
  anual: { label: 'Premium anual', price: 79 },
} as const;
export type PlanKey = keyof typeof PLANS;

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
  if (!isValidPhone(f.phone)) e.phone = 'Telefone com DDD, só números.';
  if (!isValidCpf(f.cpf)) e.cpf = 'CPF inválido.';
  if (needsCard(f.method)) {
    if (!isValidCardNumber(f.cardNumber)) e.cardNumber = 'Número do cartão inválido.';
    if (f.cardName.trim().length < 3) e.cardName = 'Nome como está no cartão.';
    if (!isValidExpiry(f.cardExpiry, now)) e.cardExpiry = 'Validade no formato MM/AA.';
    if (!/^\d{3,4}$/.test(f.cardCvv)) e.cardCvv = '3 ou 4 números.';
  }
  return e;
}

export const cardRequired = needsCard;
