import { useState } from 'react';
import { MessageCircleQuestion } from 'lucide-react';
import type { Answer, Question } from '@sq/core';
import { Button, Modal } from './kit';
import { Markdown } from './Markdown';

/**
 * "Quero entender meu erro": explains the mistake with the saved explanation and,
 * when an AI provider is configured, a personalized tutor explanation (see lib/ai).
 */
export function TutorButton({ question, answer }: { question: Question; answer: Answer | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}><MessageCircleQuestion className="size-4" /> Quero entender meu erro</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Entendendo o erro" wide>
        <TutorPanel question={question} answer={answer} />
      </Modal>
    </>
  );
}

export function TutorPanel({ question }: { question: Question; answer: Answer | null }) {
  return (
    <div className="space-y-4 text-sm">
      {question.explanation ? <Markdown>{question.explanation}</Markdown> : <p className="text-ink-400">Esta questão não tem explicação salva.</p>}
      <p className="rounded-xl bg-ink-800 px-4 py-3 text-xs text-ink-400">Configure um provedor de IA em Configurações para receber uma explicação personalizada do seu erro.</p>
    </div>
  );
}
