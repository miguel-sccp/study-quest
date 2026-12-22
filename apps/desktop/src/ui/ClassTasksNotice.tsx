import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import { cloudConfigured, useSession } from '../lib/cloud';
import { kindLabel, myActivities, pendingActivities } from '../lib/teacherPlan';

const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });

/** Aviso no Início: tarefas da turma com prazo chegando ou novas. Some quando não há nada. */
export function ClassTasksNotice() {
  const { session } = useSession();
  const q = useQuery({ queryKey: ['cloud', 'my-activities'], enabled: cloudConfigured && !!session, staleTime: 5 * 60_000, queryFn: myActivities, retry: false });
  const list = pendingActivities(q.data ?? []).slice(0, 3);
  if (!list.length) return null;
  return (
    <Link to="/turmas" className="mb-6 block rounded-2xl border border-info-400/40 bg-info-400/10 px-4 py-3 hover:bg-info-400/15">
      <div className="flex items-center gap-2 text-sm font-semibold"><ClipboardList className="size-4" /> {list.length === 1 ? 'Tarefa da turma' : `${list.length} tarefas da turma`}</div>
      <ul className="mt-1 space-y-0.5 text-sm text-ink-300">
        {list.map((a) => <li key={a.id}>{kindLabel(a.kind)} · {a.title} ({a.className}){a.due ? ` · até ${fmtDay(a.due)}` : ' · nova'}</li>)}
      </ul>
    </Link>
  );
}
