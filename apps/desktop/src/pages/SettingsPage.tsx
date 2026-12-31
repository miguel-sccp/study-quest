import { Fragment, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useSoundsOn } from '../lib/sound';
import { useMusic } from '../lib/lofi';
import { fullscreenSupported, useFullscreen } from '../lib/fullscreen';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Cloud, Download, Lock, Monitor, Moon, Sun, Upload } from 'lucide-react';
import { ACCENTS, useTheme, type ThemeChoice } from '../lib/theme';
import { openPremiumSite, usePlan } from '../lib/premium';
import { useApp } from '../lib/app';
import { DEFAULT_MONTHLY_GOAL_HOURS, useProfile } from '../lib/settings';
import { nameProblem } from '../lib/names';
import { AVATARS, FRAMES, HIDDEN_FRAMES, avatarFor, frameFor, unlockedFrames } from '../lib/avatar';
import { Avatar, AvatarView, useFrameUnlocks } from '../ui/Avatar';
import { contestPhoto, removeProfilePhoto, uploadProfilePhoto, useIsModerator, useMyPhoto, useRefreshPhoto } from '../lib/photo';
import { cloudConfigured, useSession } from '../lib/cloud';
import { syncNow, useSyncStatus } from '../lib/sync';
import { Link } from 'react-router';
import { SITE_URL, isTauri } from '../platform/env';
import { openLink } from '../lib/openLink';
import { Button, Card, Field, Input, Modal, SectionTitle, Select, cx, useToast } from '../ui/kit';
import { AccountActions } from './AccountActions';
import { AccountTypeSettings } from './AccountTypeSettings';
import { WEEKDAYS } from './Onboarding';
import { AiSettings } from './AiSettings';
import { PremiumSettings } from './PremiumSettings';
import { UsernameField } from './UsernameSettings';
import { UpdateSettings } from '../ui/Updater';
import { NotificationSettings } from '../ui/NotificationSettings';
import { LANGS, fmtTime, getLangChoice, setLangChoice, t, tk, useLang, type Lang } from '../lib/i18n';

/** Frase já traduzida com partes em JSX no lugar de {nome} (ex.: {nao} vira um <b>). */
function rich(text: string, parts: Record<string, ReactNode>) {
  return text.split(/(\{\w+\})/).map((s, i) => {
    const k = /^\{(\w+)\}$/.exec(s)?.[1];
    return k && k in parts ? <Fragment key={i}>{parts[k]}</Fragment> : s;
  });
}

export function SettingsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Configurações')}</h1>
      <ProfileSettings />
      <AccountTypeSettings />
      <AiSettings />
      <PremiumSettings />
      <LanguageSettings />
      <AppearanceSettings />
      <NotificationSettings />
      <SyncSettings />
      <BackupSettings />
      <UpdateSettings />
      <PrivacyInfo />
      <AccountSettings />
    </div>
  );
}

/** Sair e excluir conta: também ficam no fim de Turmas, mas aqui é onde todo mundo procura. */
function AccountSettings() {
  const { session } = useSession();
  if (!cloudConfigured || !session) return null;
  return (
    <section>
      <SectionTitle>{t('Sua conta')}</SectionTitle>
      <AccountActions email={session.user.email} />
    </section>
  );
}

/** Idioma das telas e do que a IA escreve (lib/aiLang.ts). As provas reais e a redação do ENEM são em português. */
function LanguageSettings() {
  useLang();
  const [choice, setChoice] = useState<Lang | 'system'>(getLangChoice);
  const pick = (v: Lang | 'system') => {
    setChoice(v);
    void setLangChoice(v);
  };
  return (
    <section>
      <SectionTitle>{t('Idioma')}</SectionTitle>
      <Card>
        <label className="block text-sm font-medium" htmlFor="sq-lang">{t('Idioma do app')}</label>
        <Select id="sq-lang" value={choice} onChange={(e) => pick(e.target.value as Lang | 'system')} className="mt-2 w-full">
          <option value="system">{t('Igual ao do sistema')}</option>
          {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
        </Select>
        <p className="mt-3 text-xs text-ink-400">{t('O que a IA escreve para você (trilhas, lições e comentários da redação) também sai nesse idioma. O que já foi criado não muda. As provas reais e a redação do ENEM são em português.')}</p>
      </Card>
    </section>
  );
}

const THEMES: { id: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: tk('Claro'), icon: Sun },
  { id: 'dark', label: tk('Escuro'), icon: Moon },
  { id: 'system', label: tk('Automático'), icon: Monitor },
];

function SoundsSetting() {
  const [on, setOn] = useSoundsOn();
  return (
    <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 border-t border-ink-700 pt-4">
      <span>
        <span className="block text-sm font-medium">{t('Sons do app')}</span>
        <span className="block text-xs text-ink-400">{t('Somzinho da abertura, dos cliques e do foguinho.')}</span>
      </span>
      <input type="checkbox" role="switch" aria-label={t('Sons do app')} checked={on} onChange={(e) => setOn(e.target.checked)} className="size-5 accent-[var(--color-brand-500)]" />
    </label>
  );
}

/** Música lo-fi de fundo: liga, desliga e volume (feita pelo próprio app, sem direito autoral). */
function MusicSetting() {
  const { on, volume, toggle, setVolume } = useMusic();
  return (
    <div className="mt-5 border-t border-ink-700 pt-4">
      <label className="flex cursor-pointer items-center justify-between gap-4">
        <span>
          <span className="block text-sm font-medium">{t('Música lo-fi de fundo')}</span>
          <span className="block text-xs text-ink-400">{t('Uma música calminha enquanto você estuda, feita pelo próprio app. Também liga no botão de música do topo.')}</span>
        </span>
        <input type="checkbox" role="switch" aria-label={t('Música lo-fi de fundo')} checked={on} onChange={toggle} className="size-5 accent-[var(--color-brand-500)]" />
      </label>
      {on && (
        <label className="mt-3 flex items-center gap-3 text-xs text-ink-400">
          {t('Volume')}
          <input type="range" min={5} max={100} value={Math.round(volume * 100)} onChange={(e) => setVolume(Number(e.target.value) / 100)} className="flex-1 accent-[var(--color-brand-500)]" />
        </label>
      )}
    </div>
  );
}

function FullscreenSetting() {
  const [on, setOn] = useFullscreen();
  return (
    <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 border-t border-ink-700 pt-4">
      <span>
        <span className="block text-sm font-medium">{t('Tela cheia')}</span>
        <span className="block text-xs text-ink-400">{t('O app ocupa a tela toda. Atalho: F11 liga e desliga, Esc sai.')}</span>
      </span>
      <input type="checkbox" role="switch" aria-label={t('Tela cheia')} checked={on} onChange={(e) => setOn(e.target.checked)} className="size-5 accent-[var(--color-brand-500)]" />
    </label>
  );
}

function AppearanceSettings() {
  const { choice, setChoice, accent, setAccent } = useTheme();
  const premium = !!usePlan();
  return (
    <section>
      <SectionTitle>{t('Aparência e sons')}</SectionTitle>
      <Card>
        <div role="radiogroup" aria-label={t('Tema de cores')} className="grid grid-cols-3 gap-3">
          {THEMES.map((opt) => (
            <button key={opt.id} type="button" role="radio" aria-checked={choice === opt.id} onClick={() => setChoice(opt.id)}
              className={cx('flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-sm font-medium transition-colors', choice === opt.id ? 'border-brand-500 bg-brand-500/8 text-ink-100' : 'border-ink-700 text-ink-300 hover:bg-ink-800')}>
              <opt.icon className="size-5" /> {t(opt.label)}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-ink-400">{t('Automático segue o tema do sistema.')}</p>
        <div className="mt-5 border-t border-ink-700 pt-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium">
            {t('Cor de destaque')} {!premium && <span className="inline-flex items-center gap-1 text-xs text-ink-400"><Lock className="size-3" /> Premium</span>}
          </div>
          <div role="radiogroup" aria-label={t('Cor de destaque')} className="flex flex-wrap gap-3">
            {ACCENTS.map((a) => {
              const selected = (premium ? accent : 'verde') === a.id;
              const locked = !premium && a.id !== 'verde';
              return (
                <button key={a.id} type="button" role="radio" aria-checked={selected} aria-label={t(a.label)} title={locked ? t('{nome} (Premium)', { nome: t(a.label) }) : t(a.label)}
                  onClick={() => (locked ? void openPremiumSite() : setAccent(a.id))}
                  className={cx('grid size-10 place-items-center rounded-full border-2 transition-transform hover:scale-105', selected ? 'border-ink-100' : 'border-transparent', locked && 'opacity-50')}
                  style={{ background: a.swatch }}>
                  {selected ? <Check className="size-4 text-white" /> : locked ? <Lock className="size-3.5 text-white" /> : null}
                </button>
              );
            })}
          </div>
          {!premium && <p className="mt-2 text-xs text-ink-400">{t('Com o Premium você escolhe a cor do app.')}</p>}
        </div>
        <SoundsSetting />
        <MusicSetting />
        {fullscreenSupported && <FullscreenSetting />}
      </Card>
    </section>
  );
}

function AvatarPicker() {
  const { profile, save } = useProfile();
  const premium = !!usePlan();
  const current = avatarFor(profile.avatar, premium);
  return (
    <Field group label={<span className="flex items-center gap-2">{t('Avatar')} {!premium && <span className="inline-flex items-center gap-1 text-xs font-normal text-ink-400"><Lock className="size-3" /> {t('mais avatares e molduras no Premium')}</span>}</span>}>
      <div className="flex flex-wrap items-center gap-2">
        <Avatar size={48} className="mr-2" />
        <div role="radiogroup" aria-label={t('Avatar')} className="flex flex-wrap gap-1.5">
          {AVATARS.map((a) => {
            const locked = a.premium && !premium;
            const selected = current.id === a.id;
            return (
              <button key={a.id} type="button" role="radio" aria-checked={selected} aria-label={t(a.label)} title={locked ? t('{nome} (Premium)', { nome: t(a.label) }) : t(a.label)}
                onClick={() => (locked ? void openPremiumSite() : void save({ avatar: a.id }))}
                className={cx('relative grid size-10 place-items-center rounded-full border text-xl transition-transform hover:scale-105', selected ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700', locked && 'opacity-45')}>
                {a.emoji}
                {locked && <Lock className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full bg-ink-900 p-0.5 text-ink-300" />}
              </button>
            );
          })}
        </div>
      </div>
    </Field>
  );
}

function FramePicker() {
  const { profile, save } = useProfile();
  const unlocks = useFrameUnlocks();
  const open = unlockedFrames(unlocks);
  const current = frameFor(profile.frame, unlocks);
  const a = avatarFor(profile.avatar, unlocks.premium);
  return (
    <Field group label={t('Moldura')}>
      {/* Cartões deitados (moldura ao lado do texto): em pé, o "como ganhar" ficava espremido em várias linhas. */}
      <div role="radiogroup" aria-label={t('Moldura')} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {FRAMES.filter((f) => !HIDDEN_FRAMES.includes(f.id) || open.has(f.id)).map((f) => {
          const locked = !open.has(f.id);
          return (
            <button key={f.id} type="button" role="radio" aria-checked={current === f.id} disabled={locked} title={locked ? `${t(f.label)}: ${t(f.how)}` : t(f.label)}
              onClick={() => void save({ frame: f.id })}
              className={cx('flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm', current === f.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700', locked ? 'opacity-45' : 'hover:bg-ink-800')}>
              <AvatarView size={36} frame={f.id} label={t(f.label)} emoji={a.emoji} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t(f.label)}</span>
                {locked && <span className="mt-0.5 flex items-start gap-1 text-xs text-ink-400"><Lock className="mt-0.5 size-3 shrink-0" /> {t(f.how)}</span>}
              </span>
            </button>
          );
        })}
      </div>
      {unlocks.premium && unlocks.studyDays < 30 && <p className="mt-2 text-xs text-ink-400">{t('Você estudou em {n} de 30 dias para a moldura explosiva de 30 dias.', { n: unlocks.studyDays })}</p>}
    </Field>
  );
}

const PHOTO_STATUS = { pendente: tk('A IA de moderação não respondeu ainda. O app tenta de novo sozinho, e só você vê a foto até lá.'), aprovada: tk('Aprovada: aparece para os colegas de turma.'), recusada: tk('Foto recusada pela IA de moderação, então ela não aparece para ninguém. Envie outra foto.') } as const;

function PhotoSettings() {
  const { session } = useSession();
  const photo = useMyPhoto();
  const mod = useIsModerator();
  const refresh = useRefreshPhoto();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const send = useMutation({
    mutationFn: (f: File) => uploadProfilePhoto(f),
    onSuccess: async () => { await refresh(); toast(t('Foto enviada. A decisão da IA está logo abaixo da foto.')); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const contest = useMutation({
    mutationFn: contestPhoto,
    onSuccess: async (status) => { await refresh(); toast(status === 'aprovada' ? t('A IA olhou de novo e aprovou a foto.') : t('A IA olhou de novo e manteve a recusa.')); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const remove = useMutation({
    mutationFn: removeProfilePhoto,
    onSuccess: async () => { await refresh(); toast(t('Foto removida.')); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  if (!session) return null;
  return (
    <Field group label={t('Foto de perfil')}>
      <div className="flex flex-wrap items-center gap-3">
        {photo.data?.url && <img src={photo.data.url} alt={t('Sua foto')} className="size-12 rounded-full object-cover" />}
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) send.mutate(f); }} />
        <Button size="sm" variant="secondary" loading={send.isPending} onClick={() => input.current?.click()}>
          <Upload className="size-3.5" /> {photo.data ? t('Trocar foto') : t('Enviar foto')}
        </Button>
        {photo.data && <Button size="sm" variant="ghost" loading={remove.isPending} onClick={() => remove.mutate()}>{t('Remover')}</Button>}
        {mod.data && <Link to="/moderacao" className="text-sm text-brand-400 underline">{t('Moderação')}</Link>}
      </div>
      <p className="mt-2 text-xs text-ink-400">
        {photo.data ? t(PHOTO_STATUS[photo.data.status]) : t('A IA de moderação confere a foto antes de ela aparecer para os colegas. Ela é reduzida e enviada sem a localização do celular.')}
        {photo.data?.status === 'recusada' && photo.data.reason && <> {t('Motivo: {motivo}.', { motivo: t(photo.data.reason) })}</>}
        {photo.data?.status === 'recusada' && !photo.data.canContest && <> {t('Esta foto já teve a nova análise.')}</>}
      </p>
      {photo.data?.canContest && (
        <Button size="sm" variant="ghost" className="mt-1" loading={contest.isPending} onClick={() => contest.mutate()}>{t('Discorda? Pedir nova análise')}</Button>
      )}
    </Field>
  );
}

function ProfileSettings() {
  const { profile, save } = useProfile();
  const toast = useToast();
  const [name, setName] = useState(profile.name);
  // Quem já tinha o nome antes do filtro continua podendo salvar as metas; só o nome novo é conferido.
  const badName = name.trim() === profile.name.trim() ? null : nameProblem(name);
  const [goal, setGoal] = useState(profile.dailyGoalMinutes);
  const [monthGoal, setMonthGoal] = useState(profile.monthlyGoalHours ?? DEFAULT_MONTHLY_GOAL_HOURS);
  const [rest, setRest] = useState(profile.restWeekdays);
  return (
    <section>
      <SectionTitle>{t('Perfil')}</SectionTitle>
      <Card className="space-y-4">
        <Field label={t('Nome ou apelido')} hint={badName ? <span className="text-danger-400">{badName}</span> : undefined}><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></Field>
        <UsernameField />
        <PhotoSettings />
        <AvatarPicker />
        <FramePicker />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Meta diária (minutos)')}><Input type="number" min={5} max={600} value={goal} onChange={(e) => setGoal(Math.max(5, Math.min(600, Number(e.target.value) || 30)))} /></Field>
          <Field label={t('Meta do mês (horas)')}><Input type="number" min={1} max={300} value={monthGoal} onChange={(e) => setMonthGoal(Math.max(1, Math.min(300, Number(e.target.value) || DEFAULT_MONTHLY_GOAL_HOURS)))} /></Field>
        </div>
        <Field group label={t('Dias de descanso (não quebram a sequência)')}>
          <div className="flex gap-1.5">
            {WEEKDAYS.map((d, i) => (
              <button key={d} type="button" onClick={() => setRest((r) => (r.includes(i) ? r.filter((x) => x !== i) : [...r, i]))} className={cx('h-9 w-11 rounded-full border text-xs font-medium', rest.includes(i) ? 'border-ink-100 bg-ink-100 text-ink-900' : 'border-ink-600 text-ink-300 hover:bg-ink-800')}>{t(d)}</button>
            ))}
          </div>
        </Field>
        <div className="flex justify-end"><Button disabled={!!badName} onClick={async () => { await save({ name: name.trim(), dailyGoalMinutes: goal, monthlyGoalHours: monthGoal, restWeekdays: rest }); toast(t('Perfil salvo.')); }}>{t('Salvar')}</Button></div>
      </Card>
    </section>
  );
}

function SyncSettings() {
  const { repo, flush } = useApp();
  const { session } = useSession();
  const status = useSyncStatus();
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!cloudConfigured || !session) return null;
  const userId = session.user.id;
  async function run(force?: 'conta' | 'aparelho') {
    setBusy(true);
    const s = await syncNow(repo, flush, userId, force);
    await qc.invalidateQueries();
    setBusy(false);
    if (s.state === 'error') toast(s.message ?? t('Não deu para sincronizar.'), 'danger');
    else if (s.message && s.state === 'ok') toast(s.message);
  }
  return (
    <section>
      <SectionTitle>{t('Progresso na conta')}</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">
          {t('Seu progresso fica salvo na sua conta e aparece igual em qualquer aparelho em que você entrar. Só a sua conta vê essa cópia.')}{' '}
          {t('O texto dos PDFs e as IAs configuradas ficam só em cada aparelho.')}
        </p>
        <p className="flex items-center gap-2 text-sm">
          <Cloud className="size-4 text-ink-400" />
          {status.state === 'syncing' ? t('Sincronizando…')
            : status.state === 'ok' ? (status.at ? t('Tudo salvo às {hora}.', { hora: fmtTime(status.at, { hour: '2-digit', minute: '2-digit' }) }) : t('Tudo salvo.'))
            : status.state === 'error' ? status.message
            : status.state === 'conflict' ? status.message
            : t('Ainda não sincronizou nesta abertura.')}
        </p>
        {status.state === 'conflict' ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy} onClick={() => void run('conta')}>{t('Usar o progresso da conta')}</Button>
            <Button variant="secondary" loading={busy} onClick={() => void run('aparelho')}>{t('Usar o deste aparelho')}</Button>
            <p className="w-full text-xs text-ink-400">{t('O progresso que não for escolhido é substituído. Se quiser guardar os dois, exporte um backup antes.')}</p>
          </div>
        ) : (
          <Button variant="secondary" loading={busy || status.state === 'syncing'} onClick={() => void run()}>{t('Sincronizar agora')}</Button>
        )}
      </Card>
    </section>
  );
}

function BackupSettings() {
  const { repo, flush } = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function exportBackup() {
    setBusy(true);
    try {
      const data = await repo.exportBackup();
      const fileName = `study-quest-backup-${new Date().toISOString().slice(0, 10)}.json`;
      if (isTauri) {
        const { invoke } = await import('@tauri-apps/api/core');
        const path = await invoke<string>('save_export', { fileName, contents: JSON.stringify(data) });
        toast(t('Backup salvo em {caminho}', { caminho: path }));
        return;
      }
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast(t('Backup gerado.'));
    } catch (e) {
      toast(String((e as Error)?.message ?? e), 'danger');
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    setBusy(true);
    try {
      await repo.importBackup(pending);
      await flush();
      await qc.invalidateQueries();
      setPending(null);
      toast(t('Backup restaurado.'));
    } catch (e) {
      toast(String((e as Error).message), 'danger');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <SectionTitle>{t('Backup e restauração')}</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">
          {isTauri ? t('Seus dados ficam salvos em um banco SQLite na pasta de dados do aplicativo, com cópias automáticas diárias.') : t('Seus dados ficam salvos no armazenamento local deste navegador.')}{' '}
          {t('Gere um arquivo de backup para guardar em outro lugar ou levar para outro computador.')}{' '}
          {rich(t('As chaves de API {nao}.'), { nao: <b>{t('não são incluídas')}</b> })}
        </p>
        {isTauri && <NativeDbInfo />}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={busy && !pending} onClick={exportBackup}><Download className="size-4" /> {t('Exportar backup')}</Button>
          <Button variant="secondary" onClick={() => input.current?.click()}><Upload className="size-4" /> {t('Restaurar backup…')}</Button>
          <input ref={input} type="file" accept=".json,application/json" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              setPending(JSON.parse(await f.text()));
            } catch {
              toast(t('Arquivo de backup inválido.'), 'danger');
            }
          }} />
        </div>
      </Card>
      <Modal open={!!pending} onClose={() => setPending(null)} title={t('Restaurar backup?')} footer={<><Button variant="ghost" onClick={() => setPending(null)}>{t('Cancelar')}</Button><Button variant="danger" loading={busy} onClick={restore}>{t('Substituir meus dados')}</Button></>}>
        <p className="text-sm text-ink-300">{rich(t('Todos os dados atuais (trilhas, progresso, XP, planos) serão {substituidos} pelos do backup. Recomendamos exportar um backup dos dados atuais antes.'), { substituidos: <b>{t('substituídos')}</b> })}</p>
      </Modal>
    </section>
  );
}

interface DbInfo { path: string; size_bytes: number; backups: string[]; notice: string | null }

function NativeDbInfo() {
  const toast = useToast();
  const info = useQuery({
    queryKey: ['db-info'],
    queryFn: async () => (await import('@tauri-apps/api/core')).invoke<DbInfo>('db_info'),
  });
  if (!info.data) return null;
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-850 px-4 py-3 text-xs text-ink-400">
      <div>{t('Arquivo:')} <span className="font-mono text-ink-300">{info.data.path}</span> ({(info.data.size_bytes / 1048576).toFixed(1)} MB)</div>
      <div className="mt-1">{rich(t('Cópias automáticas (pasta {pasta}): {copias}'), { pasta: <span className="font-mono">backups</span>, copias: info.data.backups.length ? t('{n}, a mais recente {nome}', { n: info.data.backups.length, nome: info.data.backups[0] ?? '' }) : t('nenhuma ainda') })}</div>
      <button className="mt-2 text-brand-300 hover:underline" onClick={async () => {
        try {
          const p = await (await import('@tauri-apps/api/core')).invoke<string>('db_backup_now');
          toast(t('Cópia criada: {caminho}', { caminho: p }));
          void info.refetch();
        } catch (e) { toast(String(e), 'danger'); }
      }}>{t('Criar cópia agora')}</button>
    </div>
  );
}

function PrivacyInfo() {
  return (
    <section>
      <SectionTitle>{t('Privacidade')}</SectionTitle>
      <Card className="space-y-2 text-sm text-ink-300">
        <p>• {t('Seu progresso e estatísticas ficam neste aparelho e numa cópia na sua conta, que só você vê. Os arquivos dos materiais e o texto dos PDFs ficam só no aparelho.')}</p>
        <p>• {t('A leitura de arquivos e o reconhecimento de texto (OCR) acontecem localmente.')}</p>
        <p>• {t('Trechos do material só são enviados a um serviço de IA quando você pede uma geração ou explicação e configurou um provedor. O app sempre avisa antes.')}</p>
        <p>• {t('Arquivos importados nunca são executados: apenas o texto é lido.')}</p>
        {/* Abre no navegador (app instalado) ou numa aba nova. */}
        <p className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
          <button type="button" className="text-brand-400 underline" onClick={() => void openLink(`${SITE_URL}privacidade.html`)}>{t('Ler a Política de Privacidade')}</button>
          <button type="button" className="text-brand-400 underline" onClick={() => void openLink(`${SITE_URL}termos.html`)}>{t('Ler os Termos de Uso')}</button>
        </p>
      </Card>
    </section>
  );
}
