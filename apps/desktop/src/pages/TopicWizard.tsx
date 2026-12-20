import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { fmtMin, isLocalAiKind, normalizeText, topicOutlineToTrackTree, TOPIC_LEVEL_LABEL, type TopicInput, type TopicLevel, type TopicOutline, type TopicSize } from '@sq/core';
import { useApp } from '../lib/app';
import { aiErrorText, aiSupported, generateLesson, lessonGenContext, outlineTopic, useAi } from '../lib/ai';
import { useInvalidate, useSubjects } from '../lib/queries';
import { SUBJECT_COLORS } from './Library';
import { Button, Card, Field, Input, Spinner, cx, useToast } from '../ui/kit';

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

const LEVELS: { id: TopicLevel; hint: string }[] = [
  { id: 'beginner', hint: 'Nunca vi' },
  { id: 'basic', hint: 'Sei um pouco' },
  { id: 'intermediate', hint: 'Quero fixar' },
  { id: 'advanced', hint: 'Quero aprofundar' },
];

const chip = (on: boolean) =>
  cx('rounded-full border px-4 py-2 text-sm font-medium transition-colors', on ? 'border-brand-500 bg-brand-500 text-on-brand' : 'border-ink-600 text-ink-300 hover:bg-ink-800');

export function TopicWizard() {
  const { repo } = useApp();
  const router = useAi();
  const subjects = useSubjects();
  const invalidate = useInvalidate();
  const toast = useToast();
  const nav = useNavigate();
  const [subject, setSubject] = useState('');
  const [customSubject, setCustomSubject] = useState(false);
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState<TopicLevel>('basic');
  const [size, setSize] = useState<TopicSize>('short');
  const [focus, setFocus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outline, setOutline] = useState<{ input: TopicInput; data: TopicOutline; providerName: string } | null>(null);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const providers = useQuery({ queryKey: ['ai-active'], enabled: aiSupported, queryFn: () => router.activeProviders() });

  // Matérias do estudante primeiro, depois as comuns que ele ainda não tem.
  const mine = (subjects.data ?? []).map((s) => s.name);
  const subjectNames = [...mine, ...COMMON_SUBJECTS.map((s) => s.name).filter((n) => !mine.some((m) => normalizeText(m) === normalizeText(n)))];
  const suggestions = COMMON_SUBJECTS.find((s) => normalizeText(s.name) === normalizeText(subject))?.topics ?? [];
  const first = providers.data?.[0];
  const ready = subject.trim().length > 1 && topic.trim().length > 2;

  async function build() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const input: TopicInput = { subject: subject.trim(), topic: topic.trim(), level, size, focus: focus.trim() || undefined };
    try {
      const r = await outlineTopic(router, input);
      setOutline({ input, data: r.outline, providerName: r.providerName });
      setTitle(r.outline.title);
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setBusy(false);
    }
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
          toast('Trilha criada e primeira lição pronta, com explicação e questões.');
          nav(`/licao/${firstLesson.id}`);
          return;
        } catch {
          toast('Trilha criada. A primeira lição não ficou pronta agora: abra a lição para tentar de novo.');
        } finally {
          setPreparing(false);
        }
      } else {
        toast('Trilha criada! Cada lição é preparada pela IA quando você abrir.');
      }
      nav(`/trilha/${tree.track.id}`);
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
        <button onClick={() => setOutline(null)} className="mb-5 inline-flex items-center gap-1 text-[14px] text-brand-400 hover:underline"><ChevronLeft className="size-4" /> Mudar tema</button>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">Sua trilha está pronta para começar</h1>
        <p className="mt-1 text-[15px] text-ink-400">{outline.input.subject} · nível {TOPIC_LEVEL_LABEL[outline.input.level]} · {units.reduce((s, u) => s + u.lessons.length, 0)} lições · cerca de {fmtMin(total)}</p>
        <Card className="mt-6">
          <Field label="Nome da trilha">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
          </Field>
        </Card>
        <div className="mt-6 space-y-6">
          {units.map((u, ui) => (
            <section key={ui}>
              <div className="mb-2 text-[13px] text-ink-400">Unidade {ui + 1}</div>
              <h2 className="text-[18px] font-semibold tracking-tight">{u.title}</h2>
              {u.summary && <p className="mb-3 text-[14px] text-ink-400">{u.summary}</p>}
              <ul className="divide-y divide-ink-700 overflow-hidden rounded-2xl bg-ink-850">
                {u.lessons.map((l, li) => (
                  <li key={li} className="flex items-start gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-medium">{l.title}</div>
                      {l.goal && <div className="mt-0.5 text-[13px] text-ink-400">{l.goal}</div>}
                    </div>
                    <span className="shrink-0 pt-0.5 text-[13px] text-ink-400">{l.estMinutes} min</span>
                    <button aria-label="Remover lição" title="Remover lição" onClick={() => remove(ui, li)} className="rounded-lg p-1 text-ink-500 hover:bg-danger-500/15 hover:text-danger-400"><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {error && <p className="mt-4 whitespace-pre-line rounded-xl bg-danger-500/10 px-4 py-3 text-sm text-danger-300">{error}</p>}
        <p className="mt-6 text-[13px] text-ink-400">Ao criar, a IA já prepara a primeira lição, com explicação em passos, fórmulas, exemplos resolvidos e exercícios. As outras são preparadas quando você abrir. Cada unidade termina com um desafio.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOutline(null)}>Voltar</Button>
          <Button size="lg" loading={saving} disabled={!units.length} onClick={create}>{preparing ? 'Preparando a primeira lição…' : 'Criar trilha'}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
      <h1 className="text-[28px] font-bold leading-tight tracking-tight">Estudar um tema</h1>
      <p className="mt-1 text-[15px] text-ink-400">Escolha a matéria e o tema. A IA monta a trilha com lições e exercícios, sem precisar de material nem de turma.</p>

      <div className="mt-8 space-y-7">
        <Field group label="Matéria">
          <div className="flex flex-wrap gap-2">
            {subjectNames.map((n) => (
              <button key={n} type="button" onClick={() => { setSubject(n); setCustomSubject(false); }} className={chip(!customSubject && subject === n)}>{n}</button>
            ))}
            <button type="button" onClick={() => { setCustomSubject(true); setSubject(''); }} className={chip(customSubject)}>Outra…</button>
          </div>
          {customSubject && <Input className="mt-3" autoFocus value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ex.: Filosofia, Programação, Espanhol" maxLength={60} />}
        </Field>

        <Field label="Tema" hint={suggestions.length ? undefined : 'Escreva o assunto que você quer aprender.'}>
          <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Ex.: Equações do 2º grau" maxLength={140} onKeyDown={(e) => { if (e.key === 'Enter') void build(); }} />
          {suggestions.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {suggestions.map((t) => (
                <button key={t} type="button" onClick={() => setTopic(t)} className={cx('rounded-full px-3 py-1 text-[13px]', topic === t ? 'bg-ink-100 text-ink-900' : 'bg-ink-800 text-ink-300 hover:bg-ink-700')}>{t}</button>
              ))}
            </div>
          )}
        </Field>

        <Field group label="Quanto você já sabe?">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LEVELS.map((l) => (
              <button key={l.id} type="button" onClick={() => setLevel(l.id)} className={cx('rounded-2xl border px-3 py-2.5 text-left transition-colors', level === l.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-600 hover:bg-ink-800')}>
                <div className="text-sm font-semibold capitalize">{TOPIC_LEVEL_LABEL[l.id]}</div>
                <div className="text-xs text-ink-400">{l.hint}</div>
              </button>
            ))}
          </div>
        </Field>

        <Field group label="Tamanho da trilha">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSize('short')} className={chip(size === 'short')}>Rápida · até 1 hora</button>
            <button type="button" onClick={() => setSize('full')} className={chip(size === 'full')}>Completa · algumas horas</button>
          </div>
        </Field>

        <Field label="Algum foco? (opcional)" hint="Ex.: “para o ENEM”, “com muitos exercícios”, “só a parte de Bhaskara”.">
          <Input value={focus} onChange={(e) => setFocus(e.target.value)} maxLength={200} />
        </Field>

        {!aiSupported ? (
          <p className="rounded-2xl bg-ink-850 px-5 py-4 text-sm text-ink-300">Montar trilhas com IA funciona no aplicativo instalado (Windows, Mac, Linux ou Android).</p>
        ) : providers.isLoading ? (
          <Spinner />
        ) : !first ? (
          <p className="rounded-2xl bg-ink-850 px-5 py-4 text-sm text-ink-300">Nenhuma IA ativa. <Link className="text-brand-400 underline" to="/configuracoes#ia">Ative a IA do Study Quest</Link> (grátis, só precisa entrar na sua conta) para montar a trilha.</p>
        ) : (
          <div className="flex items-start gap-2 rounded-2xl bg-ink-850 px-5 py-4 text-[13px] text-ink-300">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-400" />
            <div>Será enviado a <b className="text-ink-100">{first.name}</b>{isLocalAiKind(first.kind) ? ' (no seu computador)' : ''} somente a matéria, o tema, o nível e o foco. Montar a trilha usa 1 pedido de IA, e cada lição usa mais 1 quando você abrir.</div>
          </div>
        )}

        {error && <p className="whitespace-pre-line rounded-xl bg-danger-500/10 px-4 py-3 text-sm text-danger-300">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          {busy && <span className="text-[13px] text-ink-400">Montando a trilha… leva uns segundos.</span>}
          <Button size="lg" loading={busy} disabled={!ready || !first} onClick={build}><Sparkles className="size-4" /> Montar trilha</Button>
        </div>
      </div>
    </div>
  );
}
