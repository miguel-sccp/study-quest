import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, ShieldCheck, Trash2, Wand2, X } from 'lucide-react';
import { fmtMin, isLocalAiKind, normalizeText, placementResult, placementScore, topicOutlineToTrackTree, TOPIC_LEVEL_LABEL, TOPIC_LEVELS_OFFERED, TOPIC_MAX_CHARS, type PlacementQuestion, type TopicInput, type TopicLevel, type TopicOutline, type TopicSize } from '@sq/core';
import { useApp } from '../lib/app';
import { aiErrorText, aiSupported, generateLesson, lessonGenContext, outlineTopic, placementTest, useAi } from '../lib/ai';
import { useInvalidate, useSubjects } from '../lib/queries';
import { SUBJECT_COLORS } from './Library';
import { Button, Card, Field, Input, Spinner, cx, useToast } from '../ui/kit';
import { InlineMd } from '../ui/Markdown';
import { t, tk, tn } from '../lib/i18n';

/** Matérias comuns com temas de exemplo: só sugestões, o estudante pode digitar qualquer coisa. */
export const COMMON_SUBJECTS: { name: string; topics: string[] }[] = [
  { name: 'Matemática', topics: ['Equações do 2º grau', 'Frações', 'Porcentagem', 'Função do 1º grau', 'Trigonometria'] },
  { name: 'Português', topics: ['Interpretação de texto', 'Concordância verbal', 'Crase', 'Figuras de linguagem'] },
  { name: 'Física', topics: ['Movimento uniforme', 'Leis de Newton', 'Energia mecânica', 'Eletricidade básica'] },
  { name: 'Química', topics: ['Tabela periódica', 'Ligações químicas', 'Estequiometria', 'Funções inorgânicas'] },
  { name: 'Biologia', topics: ['Citologia', 'Genética', 'Ecologia', 'Fisiologia humana'] },
  { name: 'História', topics: ['Revolução Francesa', 'Era Vargas', 'Brasil Colônia', 'Guerra Fria'] },
  { name: 'Geografia', topics: ['Climas do Brasil', 'Urbanização', 'Cartografia', 'Globalização'] },
  { name: 'Inglês', topics: ['Simple present', 'Past simple', 'Phrasal verbs', 'Leitura de textos'] },
];

/** Níveis para escolher (trilhas antigas com "básico" ou "intermediário" continuam funcionando). */
const LEVEL_HINT: Partial<Record<TopicLevel, string>> = {
  beginner: tk('Nunca vi ou sei pouco'),
  advanced: tk('Sei o básico, quero aprofundar'),
  expert: tk('Quero desafio de vestibular'),
};
type LevelChoice = TopicLevel | 'ai';
const LEVELS: { id: LevelChoice; label: string; hint: string }[] = [
  ...TOPIC_LEVELS_OFFERED.map((id) => ({ id, label: TOPIC_LEVEL_LABEL[id], hint: LEVEL_HINT[id] ?? '' })),
  { id: 'ai', label: tk('Deixa a IA decidir'), hint: tk('Teste rápido de 5 questões') },
];

interface Placement {
  questions: PlacementQuestion[];
  answers: (number | null)[];
  /** Questão atual; igual ao total quando o teste acabou. */
  step: number;
  /** Nível escolhido no fim (começa com o do resultado e o aluno pode trocar). */
  level: TopicLevel;
}

const chip = (on: boolean) =>
  cx('rounded-full border px-4 py-2 text-sm font-medium transition-colors', on ? 'border-brand-500 bg-brand-500 text-on-brand' : 'border-ink-600 text-ink-300 hover:bg-ink-800');

export function TopicWizard() {
  const { repo } = useApp();
  const router = useAi();
  const subjects = useSubjects();
  const invalidate = useInvalidate();
  const toast = useToast();
  const nav = useNavigate();
  // Vindo de "Estudar pra essa prova": matéria, assunto e conteúdos já preenchidos.
  const [params] = useSearchParams();
  const examId = params.get('prova');
  const [subject, setSubject] = useState(() => params.get('materia') ?? '');
  const [customSubject, setCustomSubject] = useState(false);
  const [topic, setTopic] = useState(() => (params.get('tema') ?? '').slice(0, TOPIC_MAX_CHARS));
  const [level, setLevel] = useState<LevelChoice>('beginner');
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [size, setSize] = useState<TopicSize>('short');
  const [focus, setFocus] = useState(() => params.get('foco') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outline, setOutline] = useState<{ input: TopicInput; data: TopicOutline; providerName: string } | null>(null);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const providers = useQuery({ queryKey: ['ai-active'], enabled: aiSupported, queryFn: () => router.activeProviders() });

  // Cada troca de tela (formulário, questão do teste de nível, resultado, trilha) volta para o topo.
  // Sem isso, no iPhone a área de rolagem ficava na posição do formulário (lá embaixo, perto do botão)
  // e o Safari não corrigia ao encolher a tela: o enunciado e a 1ª alternativa ficavam escondidos em cima.
  const view = outline ? 'outline' : placement ? `placement-${placement.step}` : 'form';
  useEffect(() => { document.querySelector('main')?.scrollTo({ top: 0 }); }, [view]);

  // Matérias do estudante primeiro, depois as comuns que ele ainda não tem.
  const mine = (subjects.data ?? []).map((s) => s.name);
  const subjectNames = [...mine, ...COMMON_SUBJECTS.map((s) => s.name).filter((n) => !mine.some((m) => normalizeText(m) === normalizeText(n)))];
  const suggestions = COMMON_SUBJECTS.find((s) => normalizeText(s.name) === normalizeText(subject))?.topics ?? [];
  const first = providers.data?.[0];
  const ready = subject.trim().length > 1 && topic.trim().length > 2;

  async function build(chosen: TopicLevel) {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const input: TopicInput = { subject: subject.trim(), topic: topic.trim(), level: chosen, size, focus: focus.trim() || undefined };
    try {
      const r = await outlineTopic(router, input);
      setOutline({ input, data: r.outline, providerName: r.providerName });
      setTitle(r.outline.title);
      setPlacement(null);
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  /** "Deixa a IA decidir": a IA manda as questões e o aluno responde aqui antes de montar a trilha. */
  async function startPlacement() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const questions = await placementTest(router, { subject: subject.trim(), topic: topic.trim(), focus: focus.trim() || undefined });
      setPlacement({ questions, answers: [], step: 0, level: 'beginner' });
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  function answerPlacement(choice: number | null) {
    if (!placement) return;
    const answers = [...placement.answers];
    answers[placement.step] = choice;
    const step = placement.step + 1;
    const done = step >= placement.questions.length;
    setPlacement({
      ...placement,
      answers,
      step,
      level: done ? placementResult(placement.questions, answers) : placement.level,
    });
  }

  async function create() {
    if (!outline) return;
    setSaving(true);
    try {
      const list = subjects.data ?? [];
      const name = outline.input.subject;
      const existing = list.find((s) => normalizeText(s.name) === normalizeText(name));
      const sid = existing?.id ?? (await repo.createSubject(name, SUBJECT_COLORS[list.length % SUBJECT_COLORS.length]!)).id;
      const tree = topicOutlineToTrackTree(outline.data, { subjectId: sid, input: outline.input, title });
      await repo.saveTrackTree(tree);
      invalidate();
      // A IA já prepara a primeira lição (explicação e questões juntas), para o aluno começar na hora.
      const firstLesson = tree.lessons.find((l) => l.kind === 'lesson');
      if (firstLesson) {
        setPreparing(true);
        try {
          await generateLesson(repo, router, await lessonGenContext(repo, firstLesson.id));
          invalidate();
          toast(t('Trilha criada e primeira lição pronta, com explicação e questões.'));
          // Para uma prova: primeiro o plano até o dia da prova; senão, direto para a primeira lição.
          nav(examId ? `/trilha/${tree.track.id}/plano?novo=1&prova=${examId}` : `/licao/${firstLesson.id}`);
          return;
        } catch {
          toast(t('Trilha criada. A primeira lição não ficou pronta agora: abra a lição para tentar de novo.'));
        } finally {
          setPreparing(false);
        }
      } else {
        toast(t('Trilha criada! Cada lição é preparada pela IA quando você abrir.'));
      }
      nav(examId ? `/trilha/${tree.track.id}/plano?novo=1&prova=${examId}` : `/trilha/${tree.track.id}`);
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setSaving(false);
    }
  }

  if (outline) {
    const units = outline.data.units;
    const total = units.reduce((s, u) => s + u.lessons.reduce((a, l) => a + l.estMinutes, 0), 0);
    const remove = (ui: number, li: number) => {
      const next = units.map((u, i) => (i === ui ? { ...u, lessons: u.lessons.filter((_, j) => j !== li) } : u)).filter((u) => u.lessons.length);
      setOutline({ ...outline, data: { ...outline.data, units: next } });
    };
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
        <button onClick={() => setOutline(null)} className="mb-5 inline-flex items-center gap-1 text-[14px] text-brand-400 hover:underline"><ChevronLeft className="size-4" /> {t('Mudar tema')}</button>
        <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Sua trilha está pronta para começar')}</h1>
        <p className="mt-1 text-[15px] text-ink-400">{outline.input.subject} · {t('nível {nivel}', { nivel: t(TOPIC_LEVEL_LABEL[outline.input.level]) })} · {tn(units.reduce((s, u) => s + u.lessons.length, 0), '{n} lição', '{n} lições')} · {t('cerca de {tempo}', { tempo: fmtMin(total) })}</p>
        <Card className="mt-6">
          <Field label={t('Nome da trilha')}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
          </Field>
        </Card>
        <div className="mt-6 space-y-6">
          {units.map((u, ui) => (
            <section key={ui}>
              <div className="mb-2 text-[13px] text-ink-400">{t('Unidade {n}', { n: ui + 1 })}</div>
              <h2 className="text-[18px] font-semibold tracking-tight">{u.title}</h2>
              {u.summary && <p className="mb-3 text-[14px] text-ink-400">{u.summary}</p>}
              <ul className="divide-y divide-ink-700 overflow-hidden rounded-2xl bg-ink-850">
                {u.lessons.map((l, li) => (
                  <li key={li} className="flex items-start gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-medium">{l.title}</div>
                      {l.goal && <div className="mt-0.5 text-[13px] text-ink-400">{l.goal}</div>}
                    </div>
                    <span className="shrink-0 pt-0.5 text-[13px] text-ink-400">{t('{n} min', { n: l.estMinutes })}</span>
                    <button aria-label={t('Remover lição')} title={t('Remover lição')} onClick={() => remove(ui, li)} className="rounded-lg p-1 text-ink-500 hover:bg-danger-500/15 hover:text-danger-400"><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {error && <p className="mt-4 whitespace-pre-line rounded-xl bg-danger-500/10 px-4 py-3 text-sm text-danger-300">{error}</p>}
        <p className="mt-6 text-[13px] text-ink-400">{t('Ao criar, a IA já prepara a primeira lição, com explicação em passos, fórmulas, exemplos resolvidos e exercícios. As outras são preparadas quando você abrir. Cada unidade termina com um desafio.')}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOutline(null)}>{t('Voltar')}</Button>
          <Button size="lg" loading={saving} disabled={!units.length} onClick={create}>{preparing ? t('Preparando a primeira lição…') : t('Criar trilha')}</Button>
        </div>
      </div>
    );
  }

  if (placement) {
    const total = placement.questions.length;
    const q = placement.questions[placement.step];
    const back = () => { setPlacement(null); setError(null); };
    if (q) {
      return (
        <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
          <button onClick={back} className="mb-5 inline-flex items-center gap-1 text-[14px] text-brand-400 hover:underline"><ChevronLeft className="size-4" /> {t('Voltar')}</button>
          <div className="text-[13px] text-ink-400">{t('Teste de nível')} · {topic.trim()} · {t('questão {n} de {total}', { n: placement.step + 1, total })}</div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-800"><div className="h-full bg-brand-500 transition-all" style={{ width: `${(placement.step / total) * 100}%` }} /></div>
          <div className="mt-6 text-[20px] font-semibold leading-snug"><InlineMd inherit>{q.prompt}</InlineMd></div>
          <div className="mt-5 space-y-2">
            {q.options.map((o, i) => (
              <button key={`${placement.step}-${i}`} type="button" onClick={() => answerPlacement(i)} className="flex w-full items-start gap-3 rounded-2xl border border-ink-600 px-4 py-3 text-left text-[15px] transition-colors hover:bg-ink-800">
                <span className="shrink-0 font-semibold text-ink-400">{String.fromCharCode(65 + i)})</span>
                <span className="min-w-0 flex-1"><InlineMd inherit>{o}</InlineMd></span>
              </button>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <Button variant="ghost" onClick={() => answerPlacement(null)}>{t('Não sei')}</Button>
          </div>
        </div>
      );
    }
    const right = placementScore(placement.questions, placement.answers);
    const suggested = placementResult(placement.questions, placement.answers);
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
        <button onClick={back} className="mb-5 inline-flex items-center gap-1 text-[14px] text-brand-400 hover:underline"><ChevronLeft className="size-4" /> {t('Voltar')}</button>
        <div className="text-[13px] text-ink-400">{t('Você acertou {right} de {total}', { right, total })}</div>
        <h1 className="mt-1 text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Seu nível:')} <span className="text-brand-400">{t(TOPIC_LEVEL_LABEL[suggested])}</span></h1>
        <p className="mt-1 text-[15px] text-ink-400">{t('A trilha vai ser montada nesse nível. Se preferir, troque aqui:')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {TOPIC_LEVELS_OFFERED.map((l) => (
            <button key={l} type="button" onClick={() => setPlacement({ ...placement, level: l })} className={cx(chip(placement.level === l), 'capitalize')}>{t(TOPIC_LEVEL_LABEL[l])}</button>
          ))}
        </div>
        <h2 className="mt-7 text-[17px] font-semibold">{t('Suas respostas')}</h2>
        <ol className="mt-2 divide-y divide-ink-700 overflow-hidden rounded-2xl bg-ink-850">
          {placement.questions.map((pq, i) => {
            const a = placement.answers[i];
            const ok = a === pq.correctIndex;
            return (
              <li key={i} className="flex items-start gap-3 px-4 py-3 text-[14px]">
                {ok ? <Check className="mt-1 size-4 shrink-0 text-brand-400" aria-label={t('Certa')} /> : <X className="mt-1 size-4 shrink-0 text-danger-400" aria-label={t('Errada')} />}
                <div className="min-w-0 flex-1">
                  <InlineMd inherit>{pq.prompt}</InlineMd>
                  {!ok && <div className="mt-1 text-ink-400">{a == null ? t('Você disse que não sabia.') : <InlineMd inherit>{t('Você marcou: {resposta}', { resposta: pq.options[a] ?? '' })}</InlineMd>} <InlineMd inherit>{t('Certa: {resposta}', { resposta: pq.options[pq.correctIndex] ?? '' })}</InlineMd></div>}
                </div>
              </li>
            );
          })}
        </ol>
        {error && <p className="mt-4 whitespace-pre-line rounded-xl bg-danger-500/10 px-4 py-3 text-sm text-danger-300">{error}</p>}
        <div className="mt-6 flex items-center justify-end gap-3">
          {busy && <span className="text-[13px] text-ink-400">{t('Montando a trilha… leva uns segundos.')}</span>}
          <Button size="lg" loading={busy} onClick={() => void build(placement.level)}>{t('Montar trilha')}</Button>
        </div>
      </div>
    );
  }

  const go = () => (level === 'ai' ? startPlacement() : build(level));

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
      <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Estudar um tema')}</h1>
      <p className="mt-1 text-[15px] text-ink-400">{t('Escolha a matéria e o tema. A IA monta a trilha com lições e exercícios, sem precisar de material nem de turma.')}</p>
      {examId && <p className="mt-3 rounded-xl bg-brand-500/10 px-4 py-3 text-[14px] text-brand-300">{t('Trilha para a sua prova: confira a matéria e o tema. Depois de criar, você monta o plano até o dia da prova.')}</p>}

      <div className="mt-8 space-y-7">
        <Field group label={t('Matéria')}>
          <div className="flex flex-wrap gap-2">
            {subjectNames.map((n) => (
              <button key={n} type="button" onClick={() => { setSubject(n); setCustomSubject(false); }} className={chip(!customSubject && subject === n)}>{n}</button>
            ))}
            <button type="button" onClick={() => { setCustomSubject(true); setSubject(''); }} className={chip(customSubject)}>{t('Outra…')}</button>
          </div>
          {customSubject && <Input className="mt-3" autoFocus value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t('Ex.: Filosofia, Programação, Espanhol')} maxLength={60} />}
        </Field>

        <Field label={t('Tema')} hint={topic.length >= TOPIC_MAX_CHARS * 0.8 ? <span className={cx(topic.length >= TOPIC_MAX_CHARS && 'text-danger-400')}>{topic.length >= TOPIC_MAX_CHARS ? t('Chegou no limite de {n} letras. Escreva o assunto em poucas palavras e use o campo de foco para os detalhes.', { n: TOPIC_MAX_CHARS }) : t('{n} de {max} letras', { n: topic.length, max: TOPIC_MAX_CHARS })}</span> : suggestions.length ? undefined : t('Escreva o assunto que você quer aprender.')}>
          <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={t('Ex.: Equações do 2º grau')} maxLength={TOPIC_MAX_CHARS} onKeyDown={(e) => { if (e.key === 'Enter') void go(); }} />
          {suggestions.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {suggestions.map((tp) => (
                <button key={tp} type="button" onClick={() => setTopic(tp)} className={cx('rounded-full px-3 py-1 text-[13px]', topic === tp ? 'bg-ink-100 text-ink-900' : 'bg-ink-800 text-ink-300 hover:bg-ink-700')}>{tp}</button>
              ))}
            </div>
          )}
        </Field>

        <Field group label={t('Quanto você já sabe?')}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LEVELS.map((l) => (
              <button key={l.id} type="button" onClick={() => setLevel(l.id)} className={cx('rounded-2xl border px-3 py-2.5 text-left transition-colors', level === l.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-600 hover:bg-ink-800')}>
                <div className={cx('flex items-center gap-1 text-sm font-semibold', l.id !== 'ai' && 'capitalize')}>{l.id === 'ai' && <Wand2 className="size-3.5 text-brand-400" />}{t(l.label)}</div>
                <div className="text-xs text-ink-400">{t(l.hint)}</div>
              </button>
            ))}
          </div>
        </Field>

        <Field group label={t('Tamanho da trilha')}>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSize('short')} className={chip(size === 'short')}>{t('Rápida · até 1 hora')}</button>
            <button type="button" onClick={() => setSize('full')} className={chip(size === 'full')}>{t('Completa · algumas horas')}</button>
          </div>
        </Field>

        <Field label={t('Algum foco? (opcional)')} hint={t('Ex.: “para o ENEM”, “com muitos exercícios”, “só a parte de Bhaskara”.')}>
          <Input value={focus} onChange={(e) => setFocus(e.target.value)} maxLength={200} />
        </Field>

        {!aiSupported ? (
          <p className="rounded-2xl bg-ink-850 px-5 py-4 text-sm text-ink-300">{t('Montar trilhas com IA funciona no aplicativo instalado (Windows, Mac, Linux ou Android).')}</p>
        ) : providers.isLoading ? (
          <Spinner />
        ) : !first ? (
          <p className="rounded-2xl bg-ink-850 px-5 py-4 text-sm text-ink-300">{t('Nenhuma IA ativa.')} <Link className="text-brand-400 underline" to="/configuracoes#ia">{t('Ative a IA do Study Quest')}</Link> {t('(grátis, só precisa entrar na sua conta) para montar a trilha.')}</p>
        ) : (
          <div className="flex items-start gap-2 rounded-2xl bg-ink-850 px-5 py-4 text-[13px] text-ink-300">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-400" />
            {level === 'ai' ? (
              <div>{t('Será enviado para:')} <b className="text-ink-100">{t(first.name)}</b>{isLocalAiKind(first.kind) ? <> {t('(no seu computador)')}</> : ''} {t('somente a matéria, o tema e o foco para o teste de nível (suas respostas ficam no app), e depois o nível para montar a trilha. O teste usa 1 pedido de IA, montar a trilha usa mais 1, e cada lição usa mais 1 quando você abrir.')}</div>
            ) : (
              <div>{t('Será enviado para:')} <b className="text-ink-100">{t(first.name)}</b>{isLocalAiKind(first.kind) ? <> {t('(no seu computador)')}</> : ''} {t('somente a matéria, o tema, o nível e o foco. Montar a trilha usa 1 pedido de IA, e cada lição usa mais 1 quando você abrir.')}</div>
            )}
          </div>
        )}

        {error && <p className="whitespace-pre-line rounded-xl bg-danger-500/10 px-4 py-3 text-sm text-danger-300">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          {busy && <span className="text-[13px] text-ink-400">{level === 'ai' ? t('Preparando o teste de nível… leva uns segundos.') : t('Montando a trilha… leva uns segundos.')}</span>}
          <Button size="lg" loading={busy} disabled={!ready || !first} onClick={() => void go()}>{level === 'ai' ? <><Wand2 className="size-4" /> {t('Fazer teste de nível')}</> : <>{t('Montar trilha')}</>}</Button>
        </div>
      </div>
    </div>
  );
}
