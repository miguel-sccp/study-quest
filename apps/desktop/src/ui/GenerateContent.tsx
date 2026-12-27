import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { isLocalAiKind, TOPIC_GOAL_TITLE, type Lesson } from '@sq/core';
import { useApp } from '../lib/app';
import { aiErrorText, aiSupported, generateLesson, lessonGenContext, useAi } from '../lib/ai';
import { Button, Modal, Spinner, useToast } from './kit';
import { fmtNum, t, tn } from '../lib/i18n';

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
      const n = r.generated.questions.length;
      toast(`${tn(n, 'Lição gerada com {n} exercício', 'Lição gerada com {n} exercícios')}${rej ? ` (${tn(rej, '{n} descartado na conferência', '{n} descartados na conferência')})` : ''} · ${t(r.providerName)}`);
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
      <Button size="sm" variant="boss" onClick={() => setOpen(true)}><Sparkles className="size-4" /> {t('Gerar com IA')}</Button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={t('Gerar explicações e exercícios')}
        footer={aiSupported && prep.data?.providers.length ? <>
          <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>{t('Cancelar')}</Button>
          <Button variant="boss" loading={busy} onClick={run}><Sparkles className="size-4" /> {t('Enviar e gerar')}</Button>
        </> : <Button variant="ghost" onClick={() => setOpen(false)}>{t('Fechar')}</Button>}
      >
        {!aiSupported ? (
          <p className="text-sm text-ink-300">{t('A geração com IA está disponível no aplicativo de desktop. Enquanto isso, a lição mostra o texto do seu material e os exercícios criados a partir das definições encontradas.')}</p>
        ) : prep.isLoading ? (
          <Spinner />
        ) : prep.error ? (
          <p className="text-sm text-danger-300">{String((prep.error as Error).message)}</p>
        ) : !prep.data?.providers.length ? (
          <p className="text-sm text-ink-300">{t('Nenhum provedor de IA ativo.')} <Link className="text-brand-300 underline" to="/configuracoes#ia" onClick={() => setOpen(false)}>{t('Configure um provedor')}</Link> {t('para gerar conteúdo.')}</p>
        ) : (
          <div className="space-y-3 text-sm text-ink-300">
            <p>{t('A IA vai criar introdução, explicações, exemplos, dicas, erros comuns, resumo e exercícios variados para')} <b className="text-ink-100">{prep.data.ctx.lesson.title}</b>{t(', usando somente o texto desta lição.')}</p>
            <div className="flex items-start gap-2 rounded-xl border border-ink-700 bg-ink-850 px-4 py-3">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-400" />
              <div>
                {t('Será enviado para:')} <b className="text-ink-100">{t(first!.name)}</b> {isLocalAiKind(first!.kind) ? t('({modelo}, no seu computador)', { modelo: first!.model }) : `(${first!.model})`} {chars > 14000 ? t('o texto desta lição ({n} caracteres, limitado a 14.000) e os títulos da trilha e da unidade.', { n: fmtNum(chars) }) : t('o texto desta lição ({n} caracteres) e os títulos da trilha e da unidade.', { n: fmtNum(chars) })}
                {prep.data.providers.length > 1 && <> {t('Se ele falhar, o próximo provedor da lista será usado.')}</>} {t('Nenhum outro dado seu é enviado.')}
              </div>
            </div>
            <p className="text-xs text-ink-400">{t('O conteúdo gerado é conferido antes de ser salvo (exercícios com resposta inconsistente são descartados). Trechos que não vêm do material aparecem marcados como complemento externo.')}</p>
            {busy && <p className="flex items-center gap-2 text-ink-200"><Spinner /> {t('Gerando… isso pode levar até um minuto.')}</p>}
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
      toast(tn(r.generated.questions.length, 'Lição pronta, com {n} exercício.', 'Lição pronta, com {n} exercícios.'));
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
        <p className="mx-auto mt-6 max-w-md text-sm text-ink-400">{t('As lições de tema são preparadas pela IA no aplicativo instalado (Windows, Mac, Linux ou Android).')}</p>
      ) : providers.isLoading ? (
        <div className="mt-6 flex justify-center"><Spinner /></div>
      ) : !first ? (
        <p className="mx-auto mt-6 max-w-md text-sm text-ink-300">{t('Nenhuma IA ativa.')} <Link className="text-brand-400 underline" to="/configuracoes#ia">{t('Ative a IA do Study Quest')}</Link> {t('para preparar esta lição.')}</p>
      ) : (
        <>
          <Button size="lg" className="mt-8" loading={busy} onClick={run}><Sparkles className="size-4" /> {busy ? t('Preparando a lição…') : t('Preparar lição')}</Button>
          <p className="mx-auto mt-4 flex max-w-md items-start justify-center gap-2 text-left text-xs text-ink-400">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-brand-400" />
            <span>{isLocalAiKind(first.kind) ? t('A IA ({nome}, no seu computador) recebe só a matéria, o tema e o objetivo desta lição. Leva até um minuto.', { nome: t(first.name) }) : t('A IA ({nome}) recebe só a matéria, o tema e o objetivo desta lição. Leva até um minuto.', { nome: t(first.name) })}</span>
          </p>
        </>
      )}
      {error && <p className="mx-auto mt-5 max-w-md whitespace-pre-line rounded-xl bg-danger-500/10 px-4 py-3 text-left text-sm text-danger-300">{error}</p>}
    </div>
  );
}
