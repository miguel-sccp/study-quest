import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageCircleQuestion, Send, Sparkles } from 'lucide-react';
import { expectedAnswerText, grade, type Answer, type Question } from '@sq/core';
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
      return a.value ? 'Verdadeiro' : 'Falso';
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
      return `passo ${a.stepIndex + 1}`;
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
      const prev = chat.map((c) => (c.q ? `Pergunta: ${c.q}\n` : '') + `Tutor: ${c.a}`).join('\n\n');
      const text = await explainMistake(router, {
        q: question,
        given: answerText(question, answer),
        feedback,
        sourceExcerpt,
        followUp: followUp ? (prev ? `${prev}\n\nNova pergunta: ${followUp}` : followUp) : undefined,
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
  return (
    <div className="space-y-4 text-sm">
      <div>
        <div className="mb-1 text-sm font-semibold text-ink-200">{t('Resposta esperada')}</div>
        <p className="whitespace-pre-line text-ink-100">{expectedAnswerText(question)}</p>
      </div>
      {question.explanation ? <Markdown>{question.explanation}</Markdown> : <p className="text-ink-400">{t('Esta questão não tem explicação salva.')}</p>}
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
            <p className="text-xs text-ink-400">{t('Envia a {ia} a questão, sua resposta e o trecho da página do material.', { ia: providers.data![0]!.name })}</p>
          </div>
        ) : (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (follow.trim()) void ask(follow.trim()); }}>
            <Input value={follow} maxLength={600} placeholder={t('Ainda com dúvida? Pergunte ao tutor…')} onChange={(e) => setFollow(e.target.value)} />
            <Button type="submit" loading={busy} disabled={!follow.trim()} aria-label={t('Enviar pergunta')}><Send className="size-4" /></Button>
          </form>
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
