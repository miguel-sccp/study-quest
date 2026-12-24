import { useQuery } from '@tanstack/react-query';
import { cloud, cloudConfigured, cloudError, useSession } from './cloud';
import { t, tk } from './i18n';
import type { PremiumPlan } from './premium';

/**
 * Dono e moderadores (migração 20261228000000_moderador.sql). O servidor confere tudo:
 * - dono (moderators.is_owner): troca o plano de qualquer conta e escolhe quem é moderador;
 * - moderador: troca só o próprio plano e vê as questões reportadas (já separadas pela IA).
 * Esconder os botões aqui é só conforto: quem não é moderador recebe not_moderator do servidor.
 */

export type StaffPlan = 'gratis' | PremiumPlan;
/** Rótulos marcados com tk(): na tela, t(p.label). */
export const STAFF_PLANS: { id: StaffPlan; label: string }[] = [
  { id: 'gratis', label: tk('Grátis') },
  { id: 'premium', label: 'Premium' },
  { id: 'professor', label: tk('Professor') },
];

const ERRORS: [RegExp, string][] = [
  [/not_moderator/, tk('Só moderadores podem fazer isso.')],
  [/not_owner/, tk('Só o dono do app pode fazer isso.')],
  [/not_found/, tk('Conta não encontrada. Confira o nome de usuário ou o e-mail.')],
  [/bad_plan/, tk('Plano inválido.')],
  [/cant_remove_owner/, tk('A conta do dono não pode deixar de ser moderadora.')],
  [/login/, tk('Entre na sua conta primeiro.')],
  [/set_my_plan|owner_|list_question_reports|review_question_report|schema cache/, tk('O servidor ainda não tem essa função. Ela entra quando a versão for publicada.')],
];
export function staffError(e: unknown): Error {
  const msg = String((e as { message?: string })?.message ?? e);
  for (const [re, text] of ERRORS) if (re.test(msg)) return new Error(t(text));
  return cloudError(e);
}
async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) throw staffError(error);
  return data as T;
}

/** O que o servidor devolve depois de uma troca: o plano novo (nulo = grátis). */
export function planResult(data: unknown): StaffPlan {
  const row = (data as { plan: PremiumPlan | null }[] | null)?.[0];
  return row?.plan ?? 'gratis';
}

/** Moderador (ou dono) troca o próprio plano, sem pagar. */
export async function setMyPlan(plan: StaffPlan): Promise<StaffPlan> {
  return planResult(await call('set_my_plan', { p_plan: plan }));
}

export function useIsOwner() {
  const { session } = useSession();
  return useQuery({
    queryKey: ['owner', session?.user.id],
    enabled: cloudConfigured && !!session,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await cloud().rpc('is_owner');
      return !error && data === true;
    },
  });
}

export interface StaffAccount {
  userId: string; username: string | null; displayName: string | null; email: string;
  plan: PremiumPlan | null; until: string | null; source: string | null; moderator: boolean; owner: boolean;
}
export function parseAccount(r: Record<string, unknown>): StaffAccount {
  return {
    userId: String(r.user_id), username: (r.username as string) ?? null, displayName: (r.display_name as string) ?? null,
    email: String(r.email ?? ''), plan: (r.plan as PremiumPlan) ?? null, until: (r.until as string) ?? null,
    source: (r.source as string) ?? null, moderator: !!r.moderator, owner: !!r.owner,
  };
}

/** Dono: acha uma conta pelo nome de usuário (com ou sem @) ou pelo e-mail. */
export async function lookupAccount(query: string): Promise<StaffAccount> {
  const q = query.trim();
  if (!q) throw new Error(t('Digite o nome de usuário ou o e-mail.'));
  const rows = await call<Record<string, unknown>[]>('owner_lookup_account', { p_query: q });
  if (!rows?.[0]) throw new Error(t('Conta não encontrada. Confira o nome de usuário ou o e-mail.'));
  return parseAccount(rows[0]);
}
export async function ownerSetPlan(userId: string, plan: StaffPlan): Promise<StaffPlan> {
  return planResult(await call('owner_set_plan', { p_user: userId, p_plan: plan }));
}

export interface Moderator { userId: string; name: string; owner: boolean; since: string }
export async function listModerators(): Promise<Moderator[]> {
  const rows = await call<Record<string, unknown>[]>('owner_list_moderators');
  return (rows ?? []).map((r) => ({
    userId: String(r.user_id),
    name: (r.username as string) ? `@${String(r.username)}` : (r.display_name != null ? String(r.display_name) : t('Sem nome')),
    owner: !!r.owner, since: String(r.since),
  }));
}
export const addModerator = (userId: string) => call<void>('owner_add_moderator', { p_user: userId });
export const removeModerator = (userId: string) => call<void>('owner_remove_moderator', { p_user: userId });

/** Fila da IA: o que olhar primeiro. A IA já revisou cada aviso no aparelho do aluno. */
export type Triage = 'conferir' | 'ia_discorda' | 'ia_achou' | 'ia_resolveu';
/** label e hint marcados com tk(): na tela, t(label) e t(hint). */
export const TRIAGE: Record<Triage, { label: string; hint: string; tone: 'danger' | 'xp' | 'info' | 'neutral' }> = {
  conferir: { label: tk('Conferir'), hint: tk('A IA não conseguiu decidir.'), tone: 'danger' },
  ia_discorda: { label: tk('IA discorda'), hint: tk('A IA achou a questão certa, mas o aluno reclamou.'), tone: 'xp' },
  ia_achou: { label: tk('IA achou problema'), hint: tk('A IA achou problema e não trocou a questão.'), tone: 'info' },
  ia_resolveu: { label: tk('IA resolveu'), hint: tk('A IA achou problema e já trocou a questão para o aluno.'), tone: 'neutral' },
};

export interface QuestionReportRow {
  id: number; reason: string; question: Record<string, unknown>; aiVerdict: string | null; aiNote: string | null;
  replaced: boolean; source: string | null; createdAt: string; reviewedAt: string | null; reporter: string; triage: Triage;
}
export function parseReport(r: Record<string, unknown>): QuestionReportRow {
  const tri = String(r.triage ?? 'conferir') as Triage;
  return {
    id: Number(r.id), reason: String(r.reason ?? ''), question: (r.question as Record<string, unknown>) ?? {},
    aiVerdict: (r.ai_verdict as string) ?? null, aiNote: (r.ai_note as string) ?? null, replaced: !!r.replaced,
    source: (r.source as string) ?? null, createdAt: String(r.created_at), reviewedAt: (r.reviewed_at as string) ?? null,
    reporter: String(r.reporter ?? 'aluno'), triage: tri in TRIAGE ? tri : 'conferir',
  };
}
export async function listQuestionReports(includeReviewed: boolean): Promise<QuestionReportRow[]> {
  const rows = await call<Record<string, unknown>[]>('list_question_reports', { p_include_reviewed: includeReviewed, p_limit: 100 });
  return (rows ?? []).map(parseReport);
}
export const reviewQuestionReport = (id: number, reviewed: boolean) => call<void>('review_question_report', { p_id: id, p_reviewed: reviewed });

/** Texto curto da questão reportada (os formatos variam: lição, ENEM, pergunta rápida). */
export function questionSummary(q: Record<string, unknown>): { prompt: string; options: string[] } {
  const prompt = String(q.prompt ?? q.text ?? q.statement ?? '').trim();
  const raw = Array.isArray(q.options) ? q.options : [];
  const options = raw.map((o) => (typeof o === 'string' ? o : String((o as { text?: unknown })?.text ?? ''))).filter(Boolean);
  return { prompt, options };
}
