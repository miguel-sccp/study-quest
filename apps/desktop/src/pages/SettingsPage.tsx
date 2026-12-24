import { useRef, useState, useSyncExternalStore } from 'react';
import { useSoundsOn } from '../lib/sound';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Cloud, Download, Lock, Monitor, Moon, Sun, Upload } from 'lucide-react';
import { ACCENTS, useTheme, type ThemeChoice } from '../lib/theme';
import { openPremiumSite, usePlan } from '../lib/premium';
import { useApp } from '../lib/app';
import { DEFAULT_MONTHLY_GOAL_HOURS, useProfile } from '../lib/settings';
import { nameProblem } from '../lib/names';
import { AVATARS, FRAMES, HIDDEN_FRAMES, avatarFor, frameFor, unlockedFrames } from '../lib/avatar';
import { Avatar, AvatarView, useFrameUnlocks } from '../ui/Avatar';
import { SleepyCat } from '../ui/SleepyCat';
import { CAT_BREEDS, breedFor, onBreedChange, setStoredBreed, storedBreed } from '../lib/catBreeds';
import { removeProfilePhoto, uploadProfilePhoto, useIsModerator, useMyPhoto, useRefreshPhoto } from '../lib/photo';
import { cloudConfigured, useSession } from '../lib/cloud';
import { syncNow, useSyncStatus } from '../lib/sync';
import { Link } from 'react-router';
import { isTauri } from '../platform/env';
import { Button, Card, Field, Input, Modal, SectionTitle, Select, cx, useToast } from '../ui/kit';
import { AccountTypeSettings } from './AccountTypeSettings';
import { WEEKDAYS } from './Onboarding';
import { AiSettings } from './AiSettings';
import { PremiumSettings } from './PremiumSettings';
import { UsernameSettings } from './UsernameSettings';
import { UpdateSettings } from '../ui/Updater';
import { NotificationSettings } from '../ui/NotificationSettings';
import { LANGS, getLangChoice, setLangChoice, t, useLang, type Lang } from '../lib/i18n';

export function SettingsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <h1 className="text-2xl font-bold tracking-tight">Configurações</h1>
      <LanguageSettings />
      <AppearanceSettings />
      <ProfileSettings />
      <NotificationSettings />
      <UsernameSettings />
      <AccountTypeSettings />
      <PremiumSettings />
      <AiSettings />
      <SyncSettings />
      <BackupSettings />
      <UpdateSettings />
      <PrivacyInfo />
    </div>
  );
}

/** Idioma das telas. O conteúdo de estudo (lições, questões, ENEM, redação) continua em português. */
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
        <p className="mt-3 text-xs text-ink-400">{t('As lições, as questões, o ENEM e a redação continuam em português, porque são feitos para o Brasil.')}</p>
      </Card>
    </section>
  );
}

const THEMES: { id: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'dark', label: 'Escuro', icon: Moon },
  { id: 'system', label: 'Automático', icon: Monitor },
];

function SoundsSetting() {
  const [on, setOn] = useSoundsOn();
  return (
    <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 border-t border-ink-700 pt-4">
      <span>
        <span className="block text-sm font-medium">Sons do app</span>
        <span className="block text-xs text-ink-400">Somzinho da abertura, dos cliques e do foguinho.</span>
      </span>
      <input type="checkbox" role="switch" aria-label="Sons do app" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-5 accent-[var(--color-brand-500)]" />
    </label>
  );
}

function AppearanceSettings() {
  const { choice, setChoice, accent, setAccent } = useTheme();
  const premium = !!usePlan();
  return (
    <section>
      <SectionTitle>Aparência e sons</SectionTitle>
      <Card>
        <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-3">
          {THEMES.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={choice === t.id} onClick={() => setChoice(t.id)}
              className={cx('flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-sm font-medium transition-colors', choice === t.id ? 'border-brand-500 bg-brand-500/8 text-ink-100' : 'border-ink-700 text-ink-300 hover:bg-ink-800')}>
              <t.icon className="size-5" /> {t.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-ink-400">Automático segue o tema do sistema.</p>
        <div className="mt-5 border-t border-ink-700 pt-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium">
            Cor de destaque {!premium && <span className="inline-flex items-center gap-1 text-xs text-ink-400"><Lock className="size-3" /> Premium</span>}
          </div>
          <div role="radiogroup" aria-label="Cor de destaque" className="flex flex-wrap gap-3">
            {ACCENTS.map((a) => {
              const selected = (premium ? accent : 'verde') === a.id;
              const locked = !premium && a.id !== 'verde';
              return (
                <button key={a.id} type="button" role="radio" aria-checked={selected} aria-label={a.label} title={locked ? `${a.label} (Premium)` : a.label}
                  onClick={() => (locked ? void openPremiumSite() : setAccent(a.id))}
                  className={cx('grid size-10 place-items-center rounded-full border-2 transition-transform hover:scale-105', selected ? 'border-ink-100' : 'border-transparent', locked && 'opacity-50')}
                  style={{ background: a.swatch }}>
                  {selected ? <Check className="size-4 text-white" /> : locked ? <Lock className="size-3.5 text-white" /> : null}
                </button>
              );
            })}
          </div>
          {!premium && <p className="mt-2 text-xs text-ink-400">Com o Premium você escolhe a cor do app.</p>}
        </div>
        <CatBreedPicker />
        <SoundsSetting />
      </Card>
    </section>
  );
}

function CatBreedPicker() {
  const premium = !!usePlan();
  const stored = useSyncExternalStore(onBreedChange, storedBreed);
  const current = breedFor(stored, premium);
  return (
    <div className="mt-5 border-t border-ink-700 pt-4">
      <div className="mb-1 flex items-center gap-2 text-sm font-medium">
        Raça do gatinho {!premium && <span className="inline-flex items-center gap-1 text-xs text-ink-400"><Lock className="size-3" /> Premium</span>}
      </div>
      <p className="mb-3 text-xs text-ink-400">O gatinho dorme enrolado e acorda com as cores da raça quando você abre o app.</p>
      <div role="radiogroup" aria-label="Raça do gatinho" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {CAT_BREEDS.map((b) => {
          const locked = b.premium && !premium;
          const selected = current.id === b.id;
          return (
            <button key={b.id} type="button" role="radio" aria-checked={selected} title={locked ? `${b.label} (Premium)` : b.label}
              onClick={() => (locked ? void openPremiumSite() : setStoredBreed(b.id))}
              className={cx('relative flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-center text-[11px] font-medium', selected ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 hover:bg-ink-800', locked && 'opacity-50')}>
              <SleepyCat breed={b} awake size={76} title={b.label} />
              <span>{b.id === 'padrao' ? 'Padrão' : b.label}</span>
              {locked && <Lock className="absolute right-1.5 top-1.5 size-3 text-ink-400" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AvatarPicker() {
  const { profile, save } = useProfile();
  const premium = !!usePlan();
  const current = avatarFor(profile.avatar, premium);
  return (
    <Field group label={<span className="flex items-center gap-2">Avatar {!premium && <span className="inline-flex items-center gap-1 text-xs font-normal text-ink-400"><Lock className="size-3" /> mais avatares e molduras no Premium</span>}</span>}>
      <div className="flex flex-wrap items-center gap-2">
        <Avatar size={48} className="mr-2" />
        <div role="radiogroup" aria-label="Avatar" className="flex flex-wrap gap-1.5">
          {AVATARS.map((a) => {
            const locked = a.premium && !premium;
            const selected = current.id === a.id;
            return (
              <button key={a.id} type="button" role="radio" aria-checked={selected} aria-label={a.label} title={locked ? `${a.label} (Premium)` : a.label}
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
    <Field group label="Moldura">
      <div role="radiogroup" aria-label="Moldura" className="flex flex-wrap gap-3">
        {FRAMES.filter((f) => !HIDDEN_FRAMES.includes(f.id) || open.has(f.id)).map((f) => {
          const locked = !open.has(f.id);
          return (
            <button key={f.id} type="button" role="radio" aria-checked={current === f.id} disabled={locked} title={locked ? `${f.label}: ${f.how}` : f.label}
              onClick={() => void save({ frame: f.id })}
              className={cx('flex w-28 flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-center text-xs', current === f.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700', locked ? 'opacity-45' : 'hover:bg-ink-800')}>
              <AvatarView size={36} frame={f.id} label={f.label} emoji={a.emoji} />
              <span className="font-medium">{f.label}</span>
              {locked && <span className="flex items-center gap-1 text-[11px] text-ink-400"><Lock className="size-3" /> {f.how}</span>}
            </button>
          );
        })}
      </div>
      {unlocks.premium && unlocks.studyDays < 30 && <p className="mt-2 text-xs text-ink-400">Você estudou em {unlocks.studyDays} de 30 dias para a moldura explosiva de 30 dias.</p>}
    </Field>
  );
}

const PHOTO_STATUS = { pendente: 'A IA de moderação ainda vai conferir a foto. Só você vê a foto até ela aprovar.', aprovada: 'Aprovada: aparece para os colegas de turma.', recusada: 'Recusada pela IA de moderação. Envie outra foto.' } as const;

function PhotoSettings() {
  const { session } = useSession();
  const photo = useMyPhoto();
  const mod = useIsModerator();
  const refresh = useRefreshPhoto();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const send = useMutation({
    mutationFn: (f: File) => uploadProfilePhoto(f),
    onSuccess: async () => { await refresh(); toast('Foto enviada. Ela aparece depois da aprovação.'); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const remove = useMutation({
    mutationFn: removeProfilePhoto,
    onSuccess: async () => { await refresh(); toast('Foto removida.'); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  if (!session) return null;
  return (
    <Field group label="Foto de perfil">
      <div className="flex flex-wrap items-center gap-3">
        {photo.data?.url && <img src={photo.data.url} alt="Sua foto" className="size-12 rounded-full object-cover" />}
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) send.mutate(f); }} />
        <Button size="sm" variant="secondary" loading={send.isPending} onClick={() => input.current?.click()}>
          <Upload className="size-3.5" /> {photo.data ? 'Trocar foto' : 'Enviar foto'}
        </Button>
        {photo.data && <Button size="sm" variant="ghost" loading={remove.isPending} onClick={() => remove.mutate()}>Remover</Button>}
        {mod.data && <Link to="/moderacao" className="text-sm text-brand-400 underline">Moderação</Link>}
      </div>
      <p className="mt-2 text-xs text-ink-400">
        {photo.data ? PHOTO_STATUS[photo.data.status] : 'A IA de moderação confere a foto antes de ela aparecer para os colegas. Ela é reduzida e enviada sem a localização do celular.'}
      </p>
    </Field>
  );
}

function ProfileSettings() {
  const { profile, save } = useProfile();
  const toast = useToast();
  const [name, setName] = useState(profile.name);
  const [goal, setGoal] = useState(profile.dailyGoalMinutes);
  const [monthGoal, setMonthGoal] = useState(profile.monthlyGoalHours ?? DEFAULT_MONTHLY_GOAL_HOURS);
  const [rest, setRest] = useState(profile.restWeekdays);
  return (
    <section>
      <SectionTitle>Perfil e meta diária</SectionTitle>
      <Card className="space-y-4">
        <AvatarPicker />
        <FramePicker />
        <PhotoSettings />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome ou apelido" hint={nameProblem(name) ? <span className="text-danger-400">{nameProblem(name)}</span> : undefined}><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></Field>
          <Field label="Meta diária (minutos)"><Input type="number" min={5} max={600} value={goal} onChange={(e) => setGoal(Math.max(5, Math.min(600, Number(e.target.value) || 30)))} /></Field>
          <Field label="Meta do mês (horas)"><Input type="number" min={1} max={300} value={monthGoal} onChange={(e) => setMonthGoal(Math.max(1, Math.min(300, Number(e.target.value) || DEFAULT_MONTHLY_GOAL_HOURS)))} /></Field>
        </div>
        <Field group label="Dias de descanso (não quebram a sequência)">
          <div className="flex gap-1.5">
            {WEEKDAYS.map((d, i) => (
              <button key={d} type="button" onClick={() => setRest((r) => (r.includes(i) ? r.filter((x) => x !== i) : [...r, i]))} className={cx('h-9 w-11 rounded-full border text-xs font-medium', rest.includes(i) ? 'border-ink-100 bg-ink-100 text-ink-900' : 'border-ink-600 text-ink-300 hover:bg-ink-800')}>{d}</button>
            ))}
          </div>
        </Field>
        <div className="flex justify-end"><Button disabled={!!nameProblem(name)} onClick={async () => { await save({ name: name.trim(), dailyGoalMinutes: goal, monthlyGoalHours: monthGoal, restWeekdays: rest }); toast('Perfil salvo.'); }}>Salvar</Button></div>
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
    if (s.state === 'error') toast(s.message ?? 'Não deu para sincronizar.', 'danger');
    else if (s.message && s.state === 'ok') toast(s.message);
  }
  return (
    <section>
      <SectionTitle>Progresso na conta</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">
          Seu progresso fica salvo na sua conta e aparece igual em qualquer aparelho em que você entrar. Só a sua conta vê essa cópia.
          O texto dos PDFs e as IAs configuradas ficam só em cada aparelho.
        </p>
        <p className="flex items-center gap-2 text-sm">
          <Cloud className="size-4 text-ink-400" />
          {status.state === 'syncing' ? 'Sincronizando…'
            : status.state === 'ok' ? `Tudo salvo${status.at ? ` às ${new Date(status.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}.`
            : status.state === 'error' ? status.message
            : status.state === 'conflict' ? status.message
            : 'Ainda não sincronizou nesta abertura.'}
        </p>
        {status.state === 'conflict' ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy} onClick={() => void run('conta')}>Usar o progresso da conta</Button>
            <Button variant="secondary" loading={busy} onClick={() => void run('aparelho')}>Usar o deste aparelho</Button>
            <p className="w-full text-xs text-ink-400">O progresso que não for escolhido é substituído. Se quiser guardar os dois, exporte um backup antes.</p>
          </div>
        ) : (
          <Button variant="secondary" loading={busy || status.state === 'syncing'} onClick={() => void run()}>Sincronizar agora</Button>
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
        toast(`Backup salvo em ${path}`);
        return;
      }
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('Backup gerado.');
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
      toast('Backup restaurado.');
    } catch (e) {
      toast(String((e as Error).message), 'danger');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <SectionTitle>Backup e restauração</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">
          Seus dados ficam salvos {isTauri ? 'em um banco SQLite na pasta de dados do aplicativo, com cópias automáticas diárias' : 'no armazenamento local deste navegador'}.
          Gere um arquivo de backup para guardar em outro lugar ou levar para outro computador. As chaves de API <b>não</b> são incluídas.
        </p>
        {isTauri && <NativeDbInfo />}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={busy && !pending} onClick={exportBackup}><Download className="size-4" /> Exportar backup</Button>
          <Button variant="secondary" onClick={() => input.current?.click()}><Upload className="size-4" /> Restaurar backup…</Button>
          <input ref={input} type="file" accept=".json,application/json" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              setPending(JSON.parse(await f.text()));
            } catch {
              toast('Arquivo de backup inválido.', 'danger');
            }
          }} />
        </div>
      </Card>
      <Modal open={!!pending} onClose={() => setPending(null)} title="Restaurar backup?" footer={<><Button variant="ghost" onClick={() => setPending(null)}>Cancelar</Button><Button variant="danger" loading={busy} onClick={restore}>Substituir meus dados</Button></>}>
        <p className="text-sm text-ink-300">Todos os dados atuais (trilhas, progresso, XP, planos) serão <b>substituídos</b> pelos do backup. Recomendamos exportar um backup dos dados atuais antes.</p>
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
      <div>Arquivo: <span className="font-mono text-ink-300">{info.data.path}</span> ({(info.data.size_bytes / 1048576).toFixed(1)} MB)</div>
      <div className="mt-1">Cópias automáticas (pasta <span className="font-mono">backups</span>): {info.data.backups.length ? `${info.data.backups.length}, a mais recente ${info.data.backups[0]}` : 'nenhuma ainda'}</div>
      <button className="mt-2 text-brand-300 hover:underline" onClick={async () => {
        try {
          const p = await (await import('@tauri-apps/api/core')).invoke<string>('db_backup_now');
          toast(`Cópia criada: ${p}`);
          void info.refetch();
        } catch (e) { toast(String(e), 'danger'); }
      }}>Criar cópia agora</button>
    </div>
  );
}

function PrivacyInfo() {
  return (
    <section>
      <SectionTitle>Privacidade</SectionTitle>
      <Card className="space-y-2 text-sm text-ink-300">
        <p>• Seu progresso e estatísticas ficam neste aparelho e numa cópia na sua conta, que só você vê. Os arquivos dos materiais e o texto dos PDFs ficam só no aparelho.</p>
        <p>• A leitura de arquivos e o reconhecimento de texto (OCR) acontecem localmente.</p>
        <p>• Trechos do material só são enviados a um serviço de IA quando você pede uma geração ou explicação e configurou um provedor. O app sempre avisa antes.</p>
        <p>• Arquivos importados nunca são executados: apenas o texto é lido.</p>
      </Card>
    </section>
  );
}
