import { cloud, cloudError } from './cloud';
import { SITE_URL } from '../platform/env';
import { t, tk } from './i18n';

/**
 * "Chame um amigo": cada conta tem um código de 7 letras/números (sem 0/O/1/I).
 * O amigo digita o código uma vez, nos 7 primeiros dias da conta dele. Quando ele vira assinante
 * pagante do Premium, quem indicou ganha dias de Premium (uma vez por amigo). Tudo é conferido no servidor.
 */
export const REFERRAL_CODE_LENGTH = 7;
const CODE_RE = /^[A-HJ-NP-Z2-9]{7}$/;

export interface ReferralStatus {
  code: string;
  invited: number;
  rewarded: number;
  usedCode: boolean;
  canUseUntil: string | null;
  rewardDays: number;
}

/** Deixa o código só com letras e números, em maiúsculas (aceita espaço, traço e minúsculas). */
export const cleanReferralCode = (code: string) => code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

/** Código no formato que o servidor cria (7 caracteres, sem as letras e números que confundem). */
export const isReferralCode = (code: string) => CODE_RE.test(cleanReferralCode(code));

/** Ainda dá para digitar o código de um amigo? (só nos 7 primeiros dias da conta e uma vez só) */
export function canEnterFriendCode(s: Pick<ReferralStatus, 'usedCode' | 'canUseUntil'>, now = new Date()): boolean {
  if (s.usedCode || !s.canUseUntil) return false;
  const until = Date.parse(s.canUseUntil);
  return Number.isFinite(until) && until > now.getTime();
}

/** Texto para mandar no WhatsApp ou onde a pessoa quiser. */
export const referralShareText = (code: string) =>
  t('Estuda comigo no Study Quest! Baixe em {site} e, na primeira semana, digite meu código {codigo} em Configurações > Premium.', { site: SITE_URL, codigo: code });

export function parseReferralStatus(data: unknown): ReferralStatus {
  const r = (data ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
  return {
    code: typeof r.code === 'string' ? r.code : '',
    invited: num(r.invited),
    rewarded: num(r.rewarded),
    usedCode: r.used_code === true,
    canUseUntil: typeof r.can_use_until === 'string' ? r.can_use_until : null,
    rewardDays: num(r.reward_days),
  };
}

const ERRORS: [RegExp, string][] = [
  [/referral_not_found/, tk('Código não encontrado. Confira as letras e números.')],
  [/referral_own/, tk('Esse é o seu código. Digite o código de quem te convidou.')],
  [/referral_used/, tk('Você já usou o código de um amigo.')],
  [/referral_too_late/, tk('O código de amigo só pode ser usado na primeira semana da conta.')],
  [/referral_loop/, tk('Esse amigo já usou o seu código.')],
  [/\blogin\b/, tk('Entre na sua conta antes.')],
];

/** Mensagem amigável para os erros do servidor (ou a mensagem original, se não for um deles). */
export function referralErrorText(message: string): string {
  for (const [re, text] of ERRORS) if (re.test(message)) return t(text);
  return cloudError({ message }).message;
}

export async function getReferralStatus(): Promise<ReferralStatus> {
  const { data, error } = await cloud().rpc('my_referral_status');
  if (error) throw new Error(referralErrorText(error.message));
  return parseReferralStatus(data);
}

export async function enterFriendCode(code: string): Promise<void> {
  const clean = cleanReferralCode(code);
  if (clean.length !== REFERRAL_CODE_LENGTH) throw new Error(t('O código tem {n} letras e números.', { n: REFERRAL_CODE_LENGTH }));
  const { error } = await cloud().rpc('use_referral_code', { p_code: clean });
  if (error) throw new Error(referralErrorText(error.message));
}
