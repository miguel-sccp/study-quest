import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { isLocalAiKind, TOPIC_GOAL_TITLE, type Lesson } from '@sq/core';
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

/**
 * Lição de uma trilha de matéria e tema (sem material): ainda não tem conteúdo. Um toque e a IA
 * escreve a lição a partir do objetivo; o que é enviado aparece logo abaixo do botão.
 */
export function PrepareTopicLesson({ lesson }: { lesson: Lesson }) {
  const { repo } = useApp();
  const router = useAi();
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const providers = useQuery({ queryKey: ['ai-active'], enabled: aiSupported, queryFn: () => router.activeProviders() });
  const goal = lesson.sections.find((s) => s.title === TOPIC_GOAL_TITLE)?.body;
  const first = providers.data?.[0];

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const ctx = await lessonGenContext(repo, lesson.id);
      const r = await generateLesson(repo, router, ctx);
      toast(`Lição pronta, com ${r.generated.questions.length} exercício(s).`);
      await qc.invalidateQueries();
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="animate-fade-up py-6 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-brand-500/12 text-brand-400"><Sparkles className="size-7" /></span>
      <h1 className="mt-5 text-[28px] font-bold leading-tight tracking-tight">{lesson.title}</h1>
      {goal && <p className="mx-auto mt-3 max-w-md text-[16px] leading-relaxed text-ink-300">{goal}</p>}
      {!aiSupported ? (
        <p className="mx-auto mt-6 max-w-md text-sm text-ink-400">As lições de tema são preparadas pela IA no aplicativo instalado (Windows, Mac, Linux ou Android).</p>
      ) : providers.isLoading ? (
        <div className="mt-6 flex justify-center"><Spinner /></div>
      ) : !first ? (
        <p className="mx-auto mt-6 max-w-md text-sm text-ink-300">Nenhuma IA ativa. <Link className="text-brand-400 underline" to="/configuracoes#ia">Ative a IA do Study Quest</Link> para preparar esta lição.</p>
      ) : (
        <>
          <Button size="lg" className="mt-8" loading={busy} onClick={run}><Sparkles className="size-4" /> {busy ? 'Preparando a lição…' : 'Preparar lição'}</Button>
          <p className="mx-auto mt-4 flex max-w-md items-start justify-center gap-2 text-left text-xs text-ink-400">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-brand-400" />
            <span>A IA ({first.name}{isLocalAiKind(first.kind) ? ', no seu computador' : ''}) recebe só a matéria, o tema e o objetivo desta lição. Leva até um minuto.</span>
          </p>
        </>
      )}
      {error && <p className="mx-auto mt-5 max-w-md whitespace-pre-line rounded-xl bg-danger-500/10 px-4 py-3 text-left text-sm text-danger-300">{error}</p>}
    </div>
  );
}
