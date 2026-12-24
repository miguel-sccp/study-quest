import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Crown, Flag, RotateCcw, Search, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { listPendingPhotos, moderatePhoto, useIsModerator } from '../lib/photo';
import {
  addModerator, listModerators, listQuestionReports, lookupAccount, ownerSetPlan, questionSummary, removeModerator,
  reviewQuestionReport, STAFF_PLANS, TRIAGE, useIsOwner, type StaffAccount, type StaffPlan,
} from '../lib/staff';
import { Badge, Button, Card, Empty, Field, Input, Spinner, cx, useToast } from '../ui/kit';

type Tab = 'questoes' | 'fotos' | 'dono';

/**
 * Moderação. Moderador: questões reportadas (separadas pela IA) e fotos. Dono: também troca o plano
 * de qualquer conta e escolhe os moderadores. O servidor confere cada ação.
 */
export function ModerationPage() {
  const mod = useIsModerator();
  const owner = useIsOwner();
  const [params, setParams] = useSearchParams();
  const tabs: { id: Tab; label: string }[] = [
    { id: 'questoes', label: 'Questões reportadas' },
    { id: 'fotos', label: 'Fotos' },
    ...(owner.data ? [{ id: 'dono' as Tab, label: 'Dono' }] : []),
  ];
  const asked = params.get('aba') as Tab | null;
  const tab: Tab = tabs.some((t) => t.id === asked) ? (asked as Tab) : 'questoes';

  if (mod.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!mod.data) return <div className="mx-auto max-w-xl p-8"><Card className="p-6 text-sm text-ink-300">Esta tela é só para moderadores.</Card></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-8 sm:py-8">
      <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><ShieldCheck className="size-6 text-brand-500" /> Moderação</h1>
      <div className="flex flex-wrap gap-2" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setParams({ aba: t.id }, { replace: true })}
            className={cx('rounded-full px-4 py-1.5 text-sm font-medium', tab === t.id ? 'bg-brand-500 text-white' : 'bg-ink-800 text-ink-300 hover:bg-ink-700')}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'questoes' && <ReportQueue />}
      {tab === 'fotos' && <PhotoQueue enabled={!!mod.data} />}
      {tab === 'dono' && owner.data && <OwnerPanel />}
    </div>
  );
}

/** Questões que os alunos reportaram. A IA já revisou cada uma; a fila mostra primeiro o que ela não resolveu. */
function ReportQueue() {
  const qc = useQueryClient();
  const toast = useToast();
  const [all, setAll] = useState(false);
  const reports = useQuery({ queryKey: ['question-reports', all], queryFn: () => listQuestionReports(all) });
  const review = useMutation({
    mutationFn: ({ id, done }: { id: number; done: boolean }) => reviewQuestionReport(id, done),
    onSuccess: async (_r, v) => {
      await qc.invalidateQueries({ queryKey: ['question-reports'] });
      toast(v.done ? 'Marcada como revista.' : 'Voltou para a fila.');
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-400">
        A IA revisa cada questão reportada assim que o aluno manda. Aqui ficam primeiro as que ela não conseguiu decidir e as que ela achou certas mesmo com a reclamação.
      </p>
      <label className="flex items-center gap-2 text-sm text-ink-300">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Mostrar as já revistas
      </label>
      {reports.isLoading && <Spinner />}
      {reports.error && <Card className="p-4 text-sm text-danger-400">{(reports.error as Error).message}</Card>}
      {reports.data?.length === 0 && <Empty title="Nada para revisar">Quando um aluno reportar uma questão com motivo, ela aparece aqui.</Empty>}
      {reports.data?.map((r) => {
        const q = questionSummary(r.question);
        const t = TRIAGE[r.triage];
        return (
          <Card key={r.id} className={cx('space-y-3 p-4', r.reviewedAt && 'opacity-60')}>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={t.tone}>{t.label}</Badge>
              {r.reviewedAt && <Badge tone="brand">revista</Badge>}
              <span className="text-xs text-ink-400">@{r.reporter} · {new Date(r.createdAt).toLocaleString('pt-BR')}{r.source ? ` · ${r.source}` : ''}</span>
            </div>
            <div className="text-xs text-ink-400">{t.hint}</div>
            <div className="rounded-lg bg-ink-850 px-3 py-2 text-sm"><b>Motivo do aluno:</b> {r.reason}</div>
            {r.aiNote && <div className="rounded-lg bg-ink-850 px-3 py-2 text-sm"><b>O que a IA disse:</b> {r.aiNote}</div>}
            {q.prompt && <div className="whitespace-pre-wrap text-sm text-ink-200">{q.prompt}</div>}
            {q.options.length > 0 && (
              <ol className="list-[upper-alpha] space-y-0.5 pl-6 text-sm text-ink-300">{q.options.map((o, i) => <li key={i}>{o}</li>)}</ol>
            )}
            <details className="text-xs text-ink-400">
              <summary className="cursor-pointer">Ver a questão completa</summary>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink-900 p-2">{JSON.stringify(r.question, null, 2)}</pre>
            </details>
            <div>
              {r.reviewedAt ? (
                <Button size="sm" variant="ghost" loading={review.isPending && review.variables?.id === r.id} onClick={() => review.mutate({ id: r.id, done: false })}><RotateCcw className="size-3.5" /> Voltar para a fila</Button>
              ) : (
                <Button size="sm" loading={review.isPending && review.variables?.id === r.id} onClick={() => review.mutate({ id: r.id, done: true })}><Check className="size-3.5" /> Revista</Button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/** Só o dono: troca o plano de qualquer conta e escolhe os moderadores. */
function OwnerPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [account, setAccount] = useState<StaffAccount | null>(null);
  const mods = useQuery({ queryKey: ['moderators'], queryFn: listModerators });
  const find = useMutation({
    mutationFn: () => lookupAccount(query),
    onSuccess: (a) => setAccount(a),
    onError: (e) => { setAccount(null); toast((e as Error).message, 'danger'); },
  });
  const reload = async () => {
    await qc.invalidateQueries({ queryKey: ['moderators'] });
    await qc.invalidateQueries({ queryKey: ['premium'] });
    if (account) setAccount(await lookupAccount(account.email));
  };
  const setPlan = useMutation({
    mutationFn: (p: StaffPlan) => ownerSetPlan(account!.userId, p),
    onSuccess: async (p) => { await reload(); toast(`Plano trocado para ${STAFF_PLANS.find((x) => x.id === p)?.label}.`); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const toggleMod = useMutation({
    mutationFn: ({ userId, on }: { userId: string; on: boolean }) => (on ? addModerator(userId) : removeModerator(userId)),
    onSuccess: async (_r, v) => { await reload(); toast(v.on ? 'Agora é moderador.' : 'Deixou de ser moderador.'); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const current: StaffPlan = account?.plan ?? 'gratis';
  const name = (a: StaffAccount) => (a.username ? `@${a.username}` : a.displayName || a.email);

  return (
    <div className="space-y-5">
      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-2 font-medium"><Crown className="size-4 text-xp-500" /> Plano de uma conta</div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); find.mutate(); }}>
          <Field label="Nome de usuário ou e-mail" className="min-w-48 flex-1">
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="@aluno ou email@exemplo.com" autoCapitalize="none" autoComplete="off" />
          </Field>
          <Button type="submit" variant="secondary" loading={find.isPending} disabled={!query.trim()}><Search className="size-3.5" /> Buscar</Button>
        </form>
        {account && (
          <div className="space-y-3 rounded-xl border border-ink-700 bg-ink-850 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <b>{name(account)}</b>
              <span className="text-ink-400">{account.email}</span>
              {account.owner && <Badge tone="xp">dono</Badge>}
              {account.moderator && !account.owner && <Badge tone="brand">moderador</Badge>}
            </div>
            <div className="text-xs text-ink-400">
              Plano agora: {STAFF_PLANS.find((x) => x.id === current)?.label}
              {account.plan && account.until && account.source !== 'moderador' ? ` (até ${new Date(account.until).toLocaleDateString('pt-BR')}, ${account.source})` : ''}
            </div>
            <div className="flex flex-wrap gap-2">
              {STAFF_PLANS.map((p) => (
                <Button key={p.id} size="sm" variant={current === p.id ? 'primary' : 'secondary'} disabled={setPlan.isPending || current === p.id}
                  loading={setPlan.isPending && setPlan.variables === p.id} onClick={() => setPlan.mutate(p.id)}>
                  {p.label}
                </Button>
              ))}
            </div>
            {!account.owner && (
              <Button size="sm" variant={account.moderator ? 'danger' : 'secondary'} loading={toggleMod.isPending}
                onClick={() => toggleMod.mutate({ userId: account.userId, on: !account.moderator })}>
                {account.moderator ? <><Trash2 className="size-3.5" /> Tirar de moderador</> : <><UserPlus className="size-3.5" /> Tornar moderador</>}
              </Button>
            )}
            <p className="text-xs text-ink-400">Trocar o plano aqui não cobra nada e substitui o plano que a conta tem.</p>
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-2 font-medium"><ShieldCheck className="size-4 text-brand-400" /> Moderadores</div>
        <p className="text-xs text-ink-400">Moderador vê as questões reportadas e as fotos, e troca só o próprio plano. Para adicionar, busque a conta acima.</p>
        {mods.isLoading && <Spinner />}
        {mods.data?.map((m) => (
          <div key={m.userId} className="flex items-center gap-3 text-sm">
            <span className="flex-1">{m.name}</span>
            {m.owner ? <Badge tone="xp">dono</Badge> : (
              <Button size="sm" variant="ghost" loading={toggleMod.isPending && toggleMod.variables?.userId === m.userId}
                onClick={() => toggleMod.mutate({ userId: m.userId, on: false })}><X className="size-3.5" /> Tirar</Button>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}

/** Fila de fotos de perfil para aprovar ou recusar. */
function PhotoQueue({ enabled }: { enabled: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const pending = useQuery({ queryKey: ['photo', 'pending'], queryFn: listPendingPhotos, enabled });
  const decide = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: 'aprovada' | 'recusada' }) => moderatePhoto(userId, status),
    onSuccess: async (_r, v) => {
      await qc.invalidateQueries({ queryKey: ['photo'] });
      toast(v.status === 'aprovada' ? 'Foto aprovada.' : 'Foto recusada.');
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-400">Aqui ficam as fotos com 10 denúncias de nudez, nazismo ou racismo (primeiro) e as que a IA não conseguiu decidir. Elas já estão escondidas. Se for nudez de menor de idade, não baixe nem repasse: recuse e denuncie na SaferNet (denuncie.org.br).</p>
      {pending.isLoading && <Spinner />}
      {pending.data?.length === 0 && <Empty title="Nada para revisar">Quando alguém enviar ou denunciar uma foto, ela aparece aqui.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2">
        {pending.data?.map((p) => (
          <Card key={p.userId} className="flex items-center gap-4 p-4">
            {p.url ? <img src={p.url} alt="Foto para revisar" className="size-24 shrink-0 rounded-xl object-cover" /> : <div className="grid size-24 place-items-center rounded-xl bg-ink-800 text-xs text-ink-400">sem arquivo</div>}
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-xs text-ink-400">Enviada em {new Date(p.updatedAt).toLocaleString('pt-BR')}</div>
              {p.flagged && <div className="flex items-center gap-1 text-xs font-semibold text-danger-400"><Flag className="size-3" /> Denunciada</div>}
              {p.reports > 0 && (
                <div className="text-xs text-ink-300">
                  {(['nudez', 'nazismo', 'racismo', 'outro'] as const).filter((k) => p.reasons[k] > 0).map((k) => `${p.reasons[k]} por ${k === 'outro' ? 'outro motivo' : k}`).join(', ')}
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" loading={decide.isPending && decide.variables?.userId === p.userId && decide.variables.status === 'aprovada'} onClick={() => decide.mutate({ userId: p.userId, status: 'aprovada' })}><Check className="size-3.5" /> Aprovar</Button>
                <Button size="sm" variant="danger" loading={decide.isPending && decide.variables?.userId === p.userId && decide.variables.status === 'recusada'} onClick={() => decide.mutate({ userId: p.userId, status: 'recusada' })}><X className="size-3.5" /> Recusar</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
