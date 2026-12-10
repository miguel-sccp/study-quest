import type { AiProviderRecord, Repo } from '../storage/repo';
import { AiError, AI_ERROR_TEXT, isLocalAiKind, type AiProviderKind, type AiRequest, type AiResponse, type AiTransport } from './types';

export interface AiCallResult extends AiResponse {
  providerId: string;
  providerName: string;
  costUsd: number;
}

export interface AiAttempt {
  providerId: string;
  providerName: string;
  code: string;
  message: string;
}

/** USD per million tokens, from the provider's settings (the user enters current prices). */
export function providerPricing(p: AiProviderRecord): { inPerM: number | null; outPerM: number | null } {
  if (isLocalAiKind(p.kind)) return { inPerM: 0, outPerM: 0 };
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  return { inPerM: num(p.params['priceInPerM']), outPerM: num(p.params['priceOutPerM']) };
}

export function estimateCost(p: AiProviderRecord, tokensIn: number, tokensOut: number): number {
  const { inPerM, outPerM } = providerPricing(p);
  return ((inPerM ?? 0) * tokensIn + (outPerM ?? 0) * tokensOut) / 1e6;
}

export function monthStartIso(now: Date): string {
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}

/**
 * Calls the enabled providers in priority order and falls back to the next one on any
 * failure (including a reply that fails validation). Every call is logged with tokens
 * and estimated cost; providers over their monthly budget are skipped.
 */
export class AiRouter {
  constructor(
    private readonly repo: Repo,
    private readonly transport: AiTransport,
    private readonly clock: () => Date = () => new Date(),
    /** Which providers this person may use now (e.g. own keys only on Premium). Default: all. */
    private readonly allow: (p: AiProviderRecord) => boolean = () => true,
  ) {}

  async activeProviders(): Promise<AiProviderRecord[]> {
    return (await this.repo.listAiProviders()).filter((p) => p.enabled).sort((a, b) => a.priority - b.priority);
  }

  async chat<T = string>(
    task: string,
    req: AiRequest,
    opts: { parse?: (r: AiResponse) => T; providers?: AiProviderRecord[]; requestFor?: (p: AiProviderRecord) => AiRequest } = {},
  ): Promise<AiCallResult & { value: T; attempts: AiAttempt[] }> {
    const active = opts.providers ?? (await this.activeProviders());
    const providers = active.filter(this.allow);
    if (!providers.length) {
      if (active.length) throw new AiError('premium', AI_ERROR_TEXT.premium);
      throw new AiError('no_provider', AI_ERROR_TEXT.no_provider);
    }
    const attempts: AiAttempt[] = [];
    const since = monthStartIso(this.clock());
    for (const p of providers) {
      // 0 or empty means "no limit" (the form's hint suggests 0 on Groq's free plan).
      if (p.monthlyBudgetUsd != null && p.monthlyBudgetUsd > 0) {
        const spent = await this.repo.aiSpendSince(since, p.id);
        if (spent.costUsd >= p.monthlyBudgetUsd) {
          attempts.push({ providerId: p.id, providerName: p.name, code: 'budget', message: AI_ERROR_TEXT.budget });
          continue;
        }
      }
      let res: AiResponse | null = null;
      try {
        res = await this.transport({ providerId: p.id, kind: p.kind as AiProviderKind, model: p.model, baseUrl: p.baseUrl }, opts.requestFor ? opts.requestFor(p) : req);
        const value = opts.parse ? opts.parse(res) : (res.text as T);
        const costUsd = estimateCost(p, res.tokensIn, res.tokensOut);
        await this.repo.logAiUsage({ providerId: p.id, task, model: res.model || p.model, tokensIn: res.tokensIn, tokensOut: res.tokensOut, costUsd, ok: true, errorCode: null });
        return { ...res, providerId: p.id, providerName: p.name, costUsd, value, attempts };
      } catch (e) {
        const code = e instanceof AiError ? e.code : 'invalid_response';
        const message = e instanceof AiError ? e.message : `${AI_ERROR_TEXT.invalid_response} ${(e as Error).message ?? ''}`.trim();
        attempts.push({ providerId: p.id, providerName: p.name, code, message });
        await this.repo.logAiUsage({
          providerId: p.id,
          task,
          model: res?.model || p.model,
          tokensIn: res?.tokensIn ?? 0,
          tokensOut: res?.tokensOut ?? 0,
          costUsd: res ? estimateCost(p, res.tokensIn, res.tokensOut) : 0,
          ok: false,
          errorCode: code,
        });
      }
    }
    const last = attempts.at(-1)!;
    const err = new AiError(last.code as AiError['code'], attempts.length > 1 ? `${last.message} (tentados ${attempts.length} provedores)` : last.message, last.providerId);
    (err as AiError & { attempts: AiAttempt[] }).attempts = attempts;
    throw err;
  }
}
