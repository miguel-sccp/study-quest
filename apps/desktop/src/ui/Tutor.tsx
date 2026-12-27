import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageCircleQuestion, Send, Sparkles } from 'lucide-react';
import { BUILTIN_AI_KIND, expectedAnswerText, explanationOf, grade, type Answer, type Question } from '@sq/core';
import { useApp } from '../lib/app';
import { aiErrorText, aiSupported, explainMistake, useAi } from '../lib/ai';
import { Button, Input, Modal, Spinner } from './kit';
import { Markdown } from './Markdown';
import { t } from '../lib/i18n';

/** "Quero entender meu erro": saved explanation first; with AI configured, a personalized one. */
export function TutorButton({ question, answer }: { question: Question; answer: Answer | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}><MessageCircleQuestion className="size-4" /> {t('Quero entender meu erro')}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('Entendendo o erro')} wide>
        <TutorPanel question={question} answer={answer} />
      </Modal>
    </>
  );
}

/** Human-readable version of what the student answered. */
export function answerText(q: Question, a: Answer | null): string {
  if (!a) return '';
  switch (a.type) {
    case 'multiple_choice':
      return q.type === 'multiple_choice' ? q.options.filter((o) => a.optionIds.includes(o.id)).map((o) => o.text).join('; ') : '';
    case 'true_false':
      return a.value ? t('Verdadeiro') : t('Falso');
    case 'fill_blank':
      return a.values.join(' / ');
    case 'short_answer':
    case 'numeric':
      return a.text;
    case 'ordering':
      return q.type === 'ordering' ? a.itemIds.map((id) => q.items.find((i) => i.id === id)?.text ?? id).join(' → ') : '';
    case 'matching':
      return q.type === 'matching' ? q.pairs.map((p, i) => `${p.left} → ${a.rightForLeft[i] ?? '?'}`).join('; ') : '';
    case 'find_error':
      return t('passo {n}', { n: a.stepIndex + 1 });
    case 'essay':
      return a.text;
  }
}

export function TutorPanel({ question, answer }: { question: Question; answer: Answer | null }) {
  const { repo } = useApp();
  const router = useAi();
  const providers = useQuery({ queryKey: ['ai-active'], queryFn: () => router.activeProviders(), enabled: aiSupported });
  const [chat, setChat] = useState<{ q?: string; a: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [follow, setFollow] = useState('');

  async function ask(followUp?: string) {
    setBusy(true);
    setError(null);
    try {
      const pageRef = question.sourceRefs[0];
      let sourceExcerpt: string | undefined;
      if (pageRef?.page) {
        const pages = await repo.getMaterialPages(pageRef.materialId);
        sourceExcerpt = pages.find((p) => p.page === pageRef.page)?.text;
      }
      const feedback = answer && answer.type !== 'essay' ? grade(question, answer).feedback : [];
      const text = await explainMistake(router, {
        q: question,
        given: answerText(question, answer),
        feedback,
        sourceExcerpt,
        history: chat,
        followUp,
      });
      setChat((c) => [...c, { q: followUp, a: text }]);
      setFollow('');
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const canAi = aiSupported && !!providers.data?.length;
  const ai = providers.data?.[0];
  const given = answerText(question, answer);
  const why = explanationOf(question);
  const hasPage = !!question.sourceRefs[0]?.page;
  return (
    <div className="space-y-4 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        {given && (
          <div className="rounded-xl bg-danger-500/8 px-4 py-3">
            <div className="mb-1 text-sm font-semibold text-danger-400">{t('Sua resposta')}</div>
            <Markdown className="text-sm text-ink-100 [&_p]:my-0">{given}</Markdown>
          </div>
        )}
        <div className="rounded-xl bg-brand-500/8 px-4 py-3">
          <div className="mb-1 text-sm font-semibold text-brand-400">{t('Resposta esperada')}</div>
          <Markdown className="text-sm text-ink-100 [&_p]:my-0">{expectedAnswerText(question)}</Markdown>
        </div>
      </div>
      {why ? <Markdown>{why}</Markdown> : <p className="text-ink-400">{canAi ? t('Esta questão não tem explicação salva. A IA pode explicar o porquê, com o passo a passo.') : t('Esta questão não tem explicação salva.')}</p>}
      {chat.map((c, i) => (
        <div key={i} className="space-y-2">
          {c.q && <p className="rounded-xl bg-ink-800 px-4 py-2 text-ink-200">{t('Você: {texto}', { texto: c.q })}</p>}
          <div className="rounded-xl border border-boss-500/30 bg-boss-500/5 px-4 py-3"><Markdown>{c.a}</Markdown></div>
        </div>
      ))}
      {error && <p className="whitespace-pre-line rounded-xl bg-danger-500/10 px-4 py-3 text-danger-300">{error}</p>}
      {canAi ? (
        chat.length === 0 ? (
          <div className="space-y-2">
            <Button variant="boss" size="sm" loading={busy} onClick={() => ask()}><Sparkles className="size-4" /> {t('Explicar meu erro com IA')}</Button>
            <p className="text-xs text-ink-400">
              {hasPage ? t('Enviamos para {ia}: a questão, sua resposta e o trecho da página do material.', { ia: t(ai!.name) }) : t('Enviamos para {ia}: a questão e sua resposta.', { ia: t(ai!.name) })}
              {ai!.kind === BUILTIN_AI_KIND && <> {t('Usa 1 pedido de IA do seu dia.')}</>}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (follow.trim()) void ask(follow.trim()); }}>
            <Input value={follow} maxLength={600} placeholder={t('Ainda com dúvida? Pergunte ao tutor…')} onChange={(e) => setFollow(e.target.value)} />
            <Button type="submit" loading={busy} disabled={!follow.trim()} aria-label={t('Enviar pergunta')}><Send className="size-4" /></Button>
          </form>
          {ai!.kind === BUILTIN_AI_KIND && <p className="text-xs text-ink-400">{t('Cada pergunta usa 1 pedido de IA do seu dia.')}</p>}
          </div>
        )
      ) : (
        <p className="rounded-xl bg-ink-800 px-4 py-3 text-xs text-ink-400">
          {aiSupported ? t('Configure um provedor de IA em Configurações para receber uma explicação personalizada do seu erro.') : t('No aplicativo de desktop, com um provedor de IA configurado, o tutor explica seu erro de forma personalizada.')}
        </p>
      )}
      {busy && <Spinner />}
    </div>
  );
}
