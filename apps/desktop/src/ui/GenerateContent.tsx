import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { isLocalAiKind } from '@sq/core';
import { useApp } from '../lib/app';
import { aiErrorText, aiSupported, generateLesson, lessonGenContext, useAi } from '../lib/ai';
import { Button, Modal, Spinner, useToast } from './kit';

/**
 * Generates explanations and exercises for a lesson from its own material text.
 * Before anything is sent, the student sees which provider receives what.
 */
export function GenerateLessonButton({ lessonId }: { lessonId: string }) {
  const { repo } = useApp();
  const router = useAi();
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prep = useQuery({
    queryKey: ['gen-prep', lessonId],
    enabled: open,
    queryFn: async () => ({ ctx: await lessonGenContext(repo, lessonId), providers: await router.activeProviders() }),
  });

  async function run() {
    if (!prep.data) return;
    setBusy(true);
    setError(null);
    try {
      const r = await generateLesson(repo, router, prep.data.ctx);
      const rej = r.generated.rejected.length;
      toast(`Lição gerada com ${r.generated.questions.length} exercício(s)${rej ? ` (${rej} descartado(s) na validação)` : ''} · ${r.providerName}.`);
      setOpen(false);
      await qc.invalidateQueries();
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const chars = prep.data?.ctx.sourceText.length ?? 0;
  const first = prep.data?.providers[0];
  return (
    <>
      <Button size="sm" variant="boss" onClick={() => setOpen(true)}><Sparkles className="size-4" /> Gerar com IA</Button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="Gerar explicações e exercícios"
        footer={aiSupported && prep.data?.providers.length ? <>
          <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="boss" loading={busy} onClick={run}><Sparkles className="size-4" /> Enviar e gerar</Button>
        </> : <Button variant="ghost" onClick={() => setOpen(false)}>Fechar</Button>}
      >
        {!aiSupported ? (
          <p className="text-sm text-ink-300">A geração com IA está disponível no aplicativo de desktop. Enquanto isso, a lição mostra o texto do seu material e os exercícios criados a partir das definições encontradas.</p>
        ) : prep.isLoading ? (
          <Spinner />
        ) : prep.error ? (
          <p className="text-sm text-danger-300">{String((prep.error as Error).message)}</p>
        ) : !prep.data?.providers.length ? (
          <p className="text-sm text-ink-300">Nenhum provedor de IA ativo. <Link className="text-brand-300 underline" to="/configuracoes#ia" onClick={() => setOpen(false)}>Configure um provedor</Link> para gerar conteúdo.</p>
        ) : (
          <div className="space-y-3 text-sm text-ink-300">
            <p>A IA vai criar introdução, explicações, exemplos, dicas, erros comuns, resumo e exercícios variados para <b className="text-ink-100">{prep.data.ctx.lesson.title}</b>, usando somente o texto desta lição.</p>
            <div className="flex items-start gap-2 rounded-xl border border-ink-700 bg-ink-850 px-4 py-3">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-400" />
              <div>
                Será enviado a <b className="text-ink-100">{first!.name}</b> ({first!.model}{isLocalAiKind(first!.kind) ? ', no seu computador' : ''}) o texto desta lição ({chars.toLocaleString('pt-BR')} caracteres{chars > 14000 ? ', limitado a 14.000' : ''}) e os títulos da trilha e da unidade.
                {prep.data.providers.length > 1 && ' Se ele falhar, o próximo provedor da lista será usado.'} Nenhum outro dado seu é enviado.
              </div>
            </div>
            <p className="text-xs text-ink-400">O conteúdo gerado é conferido antes de ser salvo (exercícios com resposta inconsistente são descartados). Trechos que não vêm do material aparecem marcados como complemento externo.</p>
            {busy && <p className="flex items-center gap-2 text-ink-200"><Spinner /> Gerando… isso pode levar até um minuto.</p>}
            {error && <p className="whitespace-pre-line rounded-xl bg-danger-500/10 px-4 py-3 text-danger-300">{error}</p>}
          </div>
        )}
      </Modal>
    </>
  );
}
