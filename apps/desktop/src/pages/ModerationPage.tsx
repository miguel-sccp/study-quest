import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Crown, Flag, RotateCcw, Search, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { listReportedPhotos, moderatePhoto, useIsModerator } from '../lib/photo';
import {
  addModerator, listModerators, listQuestionReports, lookupAccount, ownerSetPlan, questionSummary, removeModerator,
  reviewQuestionReport, STAFF_PLANS, TRIAGE, useIsOwner, type StaffAccount, type StaffPlan,
} from '../lib/staff';
import { Badge, Button, Card, Empty, Field, Input, Spinner, cx, useToast } from '../ui/kit';
import { fmtDate, fmtDateTime, t, tk, useLang } from '../lib/i18n';

type Tab = 'questoes' | 'fotos' | 'dono';

const PHOTO_REASONS = {
  nudez: tk('{n} por nudez'),
  nazismo: tk('{n} por nazismo'),
  racismo: tk('{n} por racismo'),
  outro: tk('{n} por outro motivo'),
} as const;

/**
 * Moderação. Moderador: questões reportadas (separadas pela IA) e fotos. Dono: também troca o plano
 * de qualquer conta e escolhe os moderadores. O servidor confere cada ação.
 */
export function ModerationPage() {
  useLang();
  const mod = useIsModerator();
  const owner = useIsOwner();
  const [params, setParams] = useSearchParams();
  const tabs: { id: Tab; label: string }[] = [
    { id: 'questoes', label: t('Questões reportadas') },
    { id: 'fotos', label: t('Fotos') },
    ...(owner.data ? [{ id: 'dono' as Tab, label: t('Dono') }] : []),
  ];
  const asked = params.get('aba') as Tab | null;
  const tab: Tab = tabs.some((tb) => tb.id === asked) ? (asked as Tab) : 'questoes';

  if (mod.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!mod.data) return <div className="mx-auto max-w-xl p-8"><Card className="p-6 text-sm text-ink-300">{t('Esta tela é só para moderadores.')}</Card></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-8 sm:py-8">
      <h1 className="flex items-center gap-2 text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]"><ShieldCheck className="size-6 text-brand-500" /> {t('Moderação')}</h1>
      <div className="flex flex-wrap gap-2" role="tablist">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            role="tab"
            aria-selected={tab === tb.id}
            onClick={() => setParams({ aba: tb.id }, { replace: true })}
            className={cx('rounded-full px-4 py-1.5 text-sm font-medium', tab === tb.id ? 'bg-brand-500 text-white' : 'bg-ink-800 text-ink-300 hover:bg-ink-700')}
          >
            {tb.label}
          </button>
        ))}
      </div>
      {tab === 'questoes' && <ReportQueue />}
      {tab === 'fotos' && <ReportedPhotos enabled={!!mod.data} />}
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
      toast(v.done ? t('Marcada como revista.') : t('Voltou para a fila.'));
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-400">
        {t('A IA revisa cada questão reportada assim que o aluno manda. Aqui ficam primeiro as que ela não conseguiu decidir e as que ela achou certas mesmo com a reclamação.')}
      </p>
      <label className="flex items-center gap-2 text-sm text-ink-300">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> {t('Mostrar as já revistas')}
      </label>
      {reports.isLoading && <Spinner />}
      {reports.error && <Card className="p-4 text-sm text-danger-400">{(reports.error as Error).message}</Card>}
      {reports.data?.length === 0 && <Empty title={t('Nada para revisar')}>{t('Quando um aluno reportar uma questão com motivo, ela aparece aqui.')}</Empty>}
      {reports.data?.map((r) => {
        const q = questionSummary(r.question);
        const tri = TRIAGE[r.triage];
        return (
          <Card key={r.id} className={cx('space-y-3 p-4', r.reviewedAt && 'opacity-60')}>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={tri.tone}>{t(tri.label)}</Badge>
              {r.reviewedAt && <Badge tone="brand">{t('revista')}</Badge>}
              <span className="text-xs text-ink-400">@{r.reporter} · {fmtDateTime(r.createdAt)}{r.source ? ` · ${r.source}` : ''}</span>
            </div>
            <div className="text-xs text-ink-400">{t(tri.hint)}</div>
            <div className="rounded-lg bg-ink-850 px-3 py-2 text-sm"><b>{t('Motivo do aluno:')}</b> {r.reason}</div>
            {r.aiNote && <div className="rounded-lg bg-ink-850 px-3 py-2 text-sm"><b>{t('O que a IA disse:')}</b> {r.aiNote}</div>}
            {q.prompt && <div className="whitespace-pre-wrap text-sm text-ink-200">{q.prompt}</div>}
            {q.options.length > 0 && (
              <ol className="list-[upper-alpha] space-y-0.5 pl-6 text-sm text-ink-300">{q.options.map((o, i) => <li key={i}>{o}</li>)}</ol>
            )}
            <details className="text-xs text-ink-400">
              <summary className="cursor-pointer">{t('Ver a questão completa')}</summary>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink-900 p-2">{JSON.stringify(r.question, null, 2)}</pre>
            </details>
            <div>
              {r.reviewedAt ? (
                <Button size="sm" variant="ghost" loading={review.isPending && review.variables?.id === r.id} onClick={() => review.mutate({ id: r.id, done: false })}><RotateCcw className="size-3.5" /> {t('Voltar para a fila')}</Button>
              ) : (
                <Button size="sm" loading={review.isPending && review.variables?.id === r.id} onClick={() => review.mutate({ id: r.id, done: true })}><Check className="size-3.5" /> {t('Revista')}</Button>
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
    onSuccess: async (p) => { await reload(); toast(t('Plano trocado para {plano}.', { plano: t(STAFF_PLANS.find((x) => x.id === p)?.label ?? '') })); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const toggleMod = useMutation({
    mutationFn: ({ userId, on }: { userId: string; on: boolean }) => (on ? addModerator(userId) : removeModerator(userId)),
    onSuccess: async (_r, v) => { await reload(); toast(v.on ? t('Agora é moderador.') : t('Deixou de ser moderador.')); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const current: StaffPlan = account?.plan ?? 'gratis';
  const name = (a: StaffAccount) => (a.username ? `@${a.username}` : a.displayName || a.email);

  return (
    <div className="space-y-5">
      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-2 font-medium"><Crown className="size-4 text-xp-500" /> {t('Plano de uma conta')}</div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); find.mutate(); }}>
          <Field label={t('Nome de usuário ou e-mail')} className="min-w-48 flex-1">
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('@aluno ou email@exemplo.com')} autoCapitalize="none" autoComplete="off" />
          </Field>
          <Button type="submit" variant="secondary" loading={find.isPending} disabled={!query.trim()}><Search className="size-3.5" /> {t('Buscar')}</Button>
        </form>
        {account && (
          <div className="space-y-3 rounded-xl border border-ink-700 bg-ink-850 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <b>{name(account)}</b>
              <span className="text-ink-400">{account.email}</span>
              {account.owner && <Badge tone="xp">{t('dono')}</Badge>}
              {account.moderator && !account.owner && <Badge tone="brand">{t('moderador')}</Badge>}
            </div>
            <div className="text-xs text-ink-400">
              {t('Plano agora: {plano}', { plano: t(STAFF_PLANS.find((x) => x.id === current)?.label ?? '') })}
              {account.plan && account.until && account.source !== 'moderador' ? ' ' + t('(até {data}, {origem})', { data: fmtDate(account.until), origem: account.source ?? '' }) : ''}
            </div>
            <div className="flex flex-wrap gap-2">
              {STAFF_PLANS.map((p) => (
                <Button key={p.id} size="sm" variant={current === p.id ? 'primary' : 'secondary'} disabled={setPlan.isPending || current === p.id}
                  loading={setPlan.isPending && setPlan.variables === p.id} onClick={() => setPlan.mutate(p.id)}>
                  {t(p.label)}
                </Button>
              ))}
            </div>
            {!account.owner && (
              <Button size="sm" variant={account.moderator ? 'danger' : 'secondary'} loading={toggleMod.isPending}
                onClick={() => toggleMod.mutate({ userId: account.userId, on: !account.moderator })}>
                {account.moderator ? <><Trash2 className="size-3.5" /> {t('Tirar de moderador')}</> : <><UserPlus className="size-3.5" /> {t('Tornar moderador')}</>}
              </Button>
            )}
            <p className="text-xs text-ink-400">{t('Trocar o plano aqui não cobra nada e substitui o plano que a conta tem.')}</p>
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-2 font-medium"><ShieldCheck className="size-4 text-brand-400" /> {t('Moderadores')}</div>
        <p className="text-xs text-ink-400">{t('Moderador vê as questões reportadas e as fotos denunciadas, e troca só o próprio plano. Para adicionar, busque a conta acima.')}</p>
        {mods.isLoading && <Spinner />}
        {mods.data?.map((m) => (
          <div key={m.userId} className="flex items-center gap-3 text-sm">
            <span className="flex-1">{m.name}</span>
            {m.owner ? <Badge tone="xp">{t('dono')}</Badge> : (
              <Button size="sm" variant="ghost" loading={toggleMod.isPending && toggleMod.variables?.userId === m.userId}
                onClick={() => toggleMod.mutate({ userId: m.userId, on: false })}><X className="size-3.5" /> {t('Tirar')}</Button>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}

/** Fotos tiradas do ar pelas denúncias. A IA decide todas as fotos sozinha; aqui ninguém precisa aprovar nada. */
function ReportedPhotos({ enabled }: { enabled: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const pending = useQuery({ queryKey: ['photo', 'reported'], queryFn: listReportedPhotos, enabled });
  const decide = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: 'aprovada' | 'recusada' }) => moderatePhoto(userId, status),
    onSuccess: async (_r, v) => {
      await qc.invalidateQueries({ queryKey: ['photo'] });
      toast(v.status === 'aprovada' ? t('A foto voltou.') : t('A foto continua fora.'));
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-400">{t('A IA aprova ou recusa as fotos sozinha, então aqui não tem nada para você aprovar. Só aparecem as que saíram do ar com 10 denúncias de nudez, nazismo ou racismo, caso você queira olhar. Se for nudez de menor de idade, não baixe nem repasse: mantenha fora e denuncie na SaferNet (denuncie.org.br).')}</p>
      {pending.isLoading && <Spinner />}
      {pending.data?.length === 0 && <Empty title={t('Nenhuma foto denunciada')}>{t('A IA cuida das fotos enviadas.')}</Empty>}
      <div className="grid gap-3 sm:grid-cols-2">
        {pending.data?.map((p) => (
          <Card key={p.userId} className="flex items-center gap-4 p-4">
            {p.url ? <img src={p.url} alt={t('Foto para revisar')} className="size-24 shrink-0 rounded-xl object-cover" /> : <div className="grid size-24 place-items-center rounded-xl bg-ink-800 text-xs text-ink-400">{t('sem arquivo')}</div>}
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-xs text-ink-400">{t('Enviada em {data}', { data: fmtDateTime(p.updatedAt) })}</div>
              {p.flagged && <div className="flex items-center gap-1 text-xs font-semibold text-danger-400"><Flag className="size-3" /> {t('Denunciada')}</div>}
              {p.reports > 0 && (
                <div className="text-xs text-ink-300">
                  {(['nudez', 'nazismo', 'racismo', 'outro'] as const).filter((k) => p.reasons[k] > 0).map((k) => t(PHOTO_REASONS[k], { n: p.reasons[k] })).join(', ')}
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" loading={decide.isPending && decide.variables?.userId === p.userId && decide.variables.status === 'aprovada'} onClick={() => decide.mutate({ userId: p.userId, status: 'aprovada' })}><Check className="size-3.5" /> {t('Pôr de volta')}</Button>
                <Button size="sm" variant="danger" loading={decide.isPending && decide.variables?.userId === p.userId && decide.variables.status === 'recusada'} onClick={() => decide.mutate({ userId: p.userId, status: 'recusada' })}><X className="size-3.5" /> {t('Manter fora')}</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
