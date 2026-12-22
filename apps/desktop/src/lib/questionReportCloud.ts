import { cloud, cloudConfigured } from './cloud';
import type { ReportPayload } from './questionReport';

/**
 * Guarda o aviso no servidor (função report_question). Sem internet, sem conta ou com a tabela
 * ainda não criada, o aviso é deixado de lado em silêncio: a revisão da IA e a troca da questão
 * já aconteceram no aparelho.
 */
export async function sendQuestionReport(payload: ReportPayload): Promise<boolean> {
  if (!cloudConfigured) return false;
  try {
    const c = cloud();
    const { data } = await c.auth.getSession();
    if (!data.session) return false;
    const { error } = await c.rpc('report_question', payload as unknown as Record<string, unknown>);
    return !error;
  } catch {
    return false;
  }
}
