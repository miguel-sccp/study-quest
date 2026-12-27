import { nameProblem } from '../lib/names';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Medal } from 'lucide-react';
import { useApp } from '../lib/app';
import { useSession } from '../lib/cloud';
import { useProfile } from '../lib/settings';
import { AVATARS, avatarFor, frameFor } from '../lib/avatar';
import { CATEGORIES, UFS, categoryLabel, joinRanking, leaveRanking, myRanking, rankingTop, type CategoryId } from '../lib/ranking';
import { AvatarView, useFrameUnlocks } from '../ui/Avatar';
import { ReportPhotoButton } from '../ui/ReportPhotoButton';
import { Button, Card, Empty, ErrorBox, Field, Input, Select, Spinner, cx, useToast } from '../ui/kit';
import { fmtNum, t } from '../lib/i18n';

/**
 * Ranking de XP: nacional ou do seu estado, com filtro por categoria. Entrar é opcional e usa apelido.
 * Fotos só aparecem depois de aprovadas na moderação; senão, aparece o avatar.
 */
export function RankingPage() {
  const { session } = useSession();
  const { repo } = useApp();
  const { profile } = useProfile();
  const unlocks = useFrameUnlocks();
  const qc = useQueryClient();
  const toast = useToast();
  const [scope, setScope] = useState<'nacional' | 'estado'>('nacional');
  const [cat, setCat] = useState<CategoryId | 'todas'>('todas');

  const me = useQuery({ queryKey: ['ranking', 'me', session?.user.id], queryFn: myRanking, enabled: !!session });
  const xp = useQuery({ queryKey: ['xp-total'], queryFn: () => repo.totalXp() });
  const avatar = avatarFor(profile.avatar, unlocks.premium).id;
  const frame = frameFor(profile.frame, unlocks);

  // Atualiza o XP (e avatar/moldura) no ranking sempre que a página abre.
  useEffect(() => {
    const m = me.data;
    if (!m || xp.data == null) return;
    if (m.xp === xp.data) return;
    joinRanking({ ...m, xp: xp.data, avatar, frame }).then(() => qc.invalidateQueries({ queryKey: ['ranking'] })).catch(() => {});
  }, [me.data, xp.data, avatar, frame, qc]);

  const state = scope === 'estado' ? me.data?.state ?? null : null;
  const top = useQuery({ queryKey: ['ranking', 'top', state, cat], queryFn: () => rankingTop(state, cat === 'todas' ? null : cat), enabled: !!session && (scope === 'nacional' || !!state) });
  const leave = useMutation({ mutationFn: leaveRanking, onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['ranking'] }); toast(t('Você saiu do ranking.')); } });

  if (!session) {
    return <div className="mx-auto max-w-xl p-8"><Card className="p-6 text-sm text-ink-300">{t('Para ver e entrar no ranking,')} <Link to="/turmas" className="text-brand-400 underline">{t('entre ou crie sua conta em Turmas')}</Link>.</Card></div>;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-8 sm:py-8">
      <h1 className="flex items-center gap-2 text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]"><Medal className="size-6 text-xp-500" /> {t('Ranking')}</h1>

      {me.isLoading ? <Spinner /> : !me.data ? (
        <JoinCard xp={xp.data ?? 0} avatar={avatar} frame={frame} />
      ) : (
        <Card className="flex flex-wrap items-center gap-3 p-4 text-sm">
          <span className="flex-1">{t('Você está no ranking como')} <b>{me.data.nickname}</b> ({me.data.state}, {categoryLabel(me.data.category)}).</span>
          <Button size="sm" variant="ghost" loading={leave.isPending} onClick={() => leave.mutate()}>{t('Sair do ranking')}</Button>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(['nacional', 'estado'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={scope === s} disabled={s === 'estado' && !me.data} onClick={() => setScope(s)}
            className={cx('rounded-full border px-4 py-1.5 text-sm font-medium', scope === s ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 hover:bg-ink-800', s === 'estado' && !me.data && 'opacity-50')}>
            {s === 'nacional' ? t('Nacional') : me.data ? t('Meu estado ({uf})', { uf: me.data.state }) : t('Meu estado')}
          </button>
        ))}
        <Select aria-label={t('Categoria')} value={cat} onChange={(e) => setCat(e.target.value as CategoryId | 'todas')} className="ml-auto w-auto">
          <option value="todas">{t('Todas as categorias')}</option>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
        </Select>
      </div>

      {top.isLoading && <Spinner />}
      {top.error && <ErrorBox error={top.error} />}
      {top.data?.length === 0 && <Empty title={t('Ninguém aqui ainda')}>{t('Entre no ranking e seja o primeiro.')}</Empty>}
      <ol className="space-y-1.5">
        {top.data?.map((r) => {
          const a = AVATARS.find((x) => x.id === r.avatar) ?? AVATARS[0]!;
          return (
            <li key={r.userId} className={cx('flex items-center gap-3 rounded-xl px-3 py-2', r.isMe ? 'bg-brand-500/10' : 'bg-ink-850')}>
              <span className={cx('w-8 text-right font-bold tabular-nums', r.pos <= 3 ? 'text-xp-500' : 'text-ink-400')}>{r.pos}º</span>
              <AvatarView size={36} frame={r.frame} label={t('Avatar de {nome}', { nome: r.nickname })} emoji={a.emoji} photoUrl={r.photoUrl} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{r.nickname}{r.isMe && <> {t('(você)')}</>}</div>
                <div className="text-xs text-ink-400">{r.state} · {categoryLabel(r.category)}</div>
              </div>
              {r.photoUrl && !r.isMe && <ReportPhotoButton userId={r.userId} name={r.nickname} />}
              <span className="font-semibold tabular-nums">{t('{xp} XP', { xp: fmtNum(r.xp) })}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function JoinCard({ xp, avatar, frame }: { xp: number; avatar: string; frame: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [nickname, setNickname] = useState('');
  const [state, setState] = useState('SP');
  const [category, setCategory] = useState<CategoryId>('geral');
  const join = useMutation({
    mutationFn: () => joinRanking({ nickname, state, category, xp, avatar, frame }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['ranking'] }); toast(t('Você entrou no ranking.')); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  return (
    <Card className="space-y-4 p-5">
      <p className="text-sm text-ink-300">{t('Entre no ranking para comparar seu XP com estudantes do Brasil e do seu estado. Aparecem seu apelido, estado, categoria, XP, avatar e sua foto, se ela já foi aprovada. Use um apelido, não o seu nome completo.')}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('Apelido')} hint={nameProblem(nickname) ? <span className="text-danger-400">{nameProblem(nickname)}</span> : undefined}><Input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={24} placeholder={t('Ex.: MiguelSQ')} /></Field>
        <Field label={t('Estado')}>
          <Select value={state} onChange={(e) => setState(e.target.value)}>{UFS.map((u) => <option key={u} value={u}>{u}</option>)}</Select>
        </Field>
        <Field label={t('Categoria')}>
          <Select value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}</Select>
        </Field>
      </div>
      <Button loading={join.isPending} disabled={!nickname.trim() || !!nameProblem(nickname)} onClick={() => join.mutate()}>{t('Entrar no ranking com {xp} XP', { xp: fmtNum(xp) })}</Button>
    </Card>
  );
}
