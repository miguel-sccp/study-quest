import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, BookOpen, Check, Lock, NotebookPen, RotateCcw, Sparkles, Swords, Target, CalendarRange } from 'lucide-react';
import { fmtMin, masteryLabel, unitMastery, type Lesson, type LessonProgressStatus } from '@sq/core';
import { useTrackView } from '../lib/queries';
import { Badge, Button, Card, Progress, Ring, Spinner, cx } from '../ui/kit';

export function TrackPage() {
  const { id } = useParams();
  const q = useTrackView(id);
  const nav = useNavigate();
  if (q.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!q.data) return <div className="p-8 text-ink-400">Trilha não encontrada.</div>;
  const { tree, units, statuses, progress, concepts } = q.data;
  const total = tree.lessons.length;
  const done = tree.lessons.filter((l) => statuses.get(l.id) === 'completed').length;
  const next = tree.lessons.find((l) => statuses.get(l.id) === 'available');
  const needsContent = tree.lessons.filter((l) => l.status === 'needs_content').length;

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <Link to="/biblioteca" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-400 hover:text-ink-100"><ArrowLeft className="size-4" /> Biblioteca</Link>
      <Card className="mb-8">
        <div className="flex flex-wrap items-center gap-5">
          <Ring value={total ? done / total : 0} size={72} stroke={7}><span className="text-sm">{total ? Math.round((done / total) * 100) : 0}%</span></Ring>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold tracking-tight">{tree.track.title}</h1>
            <div className="mt-1 text-sm text-ink-400">{units.length} unidades · {done}/{total} etapas concluídas · {fmtMin(tree.units.reduce((s, u) => s + u.estMinutes, 0))} estimados</div>
            {needsContent > 0 && (
              <div className="mt-2 text-xs text-ink-400"><Sparkles className="mr-1 inline size-3.5 text-boss-400" />{needsContent} lição(ões) ainda mostram apenas o texto do material. Explicações e exercícios extras podem ser gerados com IA em Configurações → IA.</div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {next && <Button onClick={() => nav(`/licao/${next.id}`)}>{done ? 'Continuar' : 'Começar'}</Button>}
            <Link to={`/trilha/${tree.track.id}/plano`}><Button variant="secondary" className="w-full"><CalendarRange className="size-4" /> Plano e metas</Button></Link>
          </div>
        </div>
      </Card>

      <div className="space-y-10">
        {units.map((uv, ui) => {
          const m = unitMastery(uv, concepts);
          const hasConcepts = uv.lessons.some((l) => l.conceptIds.length);
          const unitDone = uv.lessons.filter((l) => statuses.get(l.id) === 'completed').length;
          const unlocked = uv.lessons.some((l) => statuses.get(l.id) !== 'locked');
          return (
            <section key={uv.unit.id} className="animate-fade-up" style={{ animationDelay: `${ui * 40}ms` }}>
              <div className={cx('mb-5 flex items-center gap-4 rounded-2xl border px-5 py-4', unlocked ? 'border-ink-600 bg-ink-850' : 'border-ink-700/60 bg-ink-900 opacity-70')}>
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-700 text-sm font-bold">{ui + 1}</div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold">{uv.unit.title}</h2>
                  <div className="mt-1 flex items-center gap-3">
                    <Progress value={uv.lessons.length ? unitDone / uv.lessons.length : 0} className="max-w-40" />
                    <span className="text-xs text-ink-400">{hasConcepts ? `domínio: ${masteryLabel(m)}` : `${unitDone}/${uv.lessons.length}`}</span>
                  </div>
                </div>
                <div className="hidden gap-1 sm:flex">
                  {Array.from({ length: uv.unit.difficulty }).map((_, i) => <span key={i} className="h-3 w-1.5 rounded-sm bg-ink-400" />)}
                </div>
                {unlocked && unitDone > 0 && (
                  <Link to={`/praticar/unidade?unit=${uv.unit.id}&track=${tree.track.id}&kind=practice`}>
                    <Button size="sm" variant="secondary"><Target className="size-3.5" /> Praticar</Button>
                  </Link>
                )}
              </div>
              <div className="relative flex flex-col items-center gap-4">
                {uv.lessons.map((l, li) => (
                  <PathNode key={l.id} lesson={l} status={statuses.get(l.id) ?? 'locked'} offset={OFFSETS[li % OFFSETS.length]!} best={progress.get(l.id)?.bestScore} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

const OFFSETS = [0, 56, 84, 56, 0, -56, -84, -56];

const ICONS: Record<Lesson['kind'], typeof BookOpen> = { lesson: BookOpen, practice: NotebookPen, review: RotateCcw, boss: Swords };

function PathNode({ lesson, status, offset, best }: { lesson: Lesson; status: LessonProgressStatus; offset: number; best?: number }) {
  const Icon = status === 'completed' ? Check : status === 'locked' ? Lock : ICONS[lesson.kind];
  const boss = lesson.kind === 'boss';
  const node = (
    <div className="group flex flex-col items-center" style={{ transform: `translateX(${offset}px)` }}>
      <div
        className={cx(
          'grid place-items-center rounded-full border-b-4 transition-transform',
          boss ? 'size-[72px]' : 'size-16',
          status === 'locked' && 'border-ink-800 bg-ink-700 text-ink-500',
          status === 'available' && (boss ? 'border-[#6b4fd0] bg-boss-500 text-white group-hover:-translate-y-0.5' : 'border-brand-600 bg-brand-500 text-ink-950 group-hover:-translate-y-0.5'),
          status === 'completed' && (boss ? 'border-[#6b4fd0] bg-boss-400/90 text-white' : 'border-[#b8860b] bg-xp-400 text-ink-950'),
          status === 'available' && 'ring-4 ring-brand-400/20',
        )}
      >
        <Icon className={boss ? 'size-8' : 'size-7'} strokeWidth={2.4} />
      </div>
      <div className="mt-2 max-w-52 text-center">
        <div className={cx('text-sm font-medium leading-tight', status === 'locked' ? 'text-ink-500' : 'text-ink-200')}>{lesson.title}</div>
        <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[11px] text-ink-400">
          {lesson.estMinutes} min
          {best !== undefined && best > 0 && <Badge tone={best >= 0.9 ? 'xp' : 'neutral'}>{Math.round(best * 100)}%</Badge>}
          {lesson.status === 'needs_content' && lesson.kind !== 'boss' && <span title="Somente o texto do material">· texto do material</span>}
        </div>
      </div>
    </div>
  );
  if (status === 'locked') return <div title="Conclua as etapas anteriores com bom desempenho para desbloquear">{node}</div>;
  return <Link to={`/licao/${lesson.id}`} aria-label={lesson.title}>{node}</Link>;
}
