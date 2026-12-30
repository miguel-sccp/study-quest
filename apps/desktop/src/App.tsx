import { useEffect } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Music2, VolumeX, BookOpen, CalendarCheck, ChevronRight, ClipboardCheck, Crown, Download, PenLine, Home, Moon, Plus, RotateCcw, Medal, Settings, Search, Sun, Trophy, UserPlus, UserRound, Users } from 'lucide-react';
import { usePlan, usePremiumOffer } from './lib/premium';
import { Avatar } from './ui/Avatar';
import { useTheme } from './lib/theme';
import { resumeMusicOnFirstGesture, useMusic } from './lib/lofi';
import { useApp } from './lib/app';
import { useProfile } from './lib/settings';
import { cx, Logo, Progress } from './ui/kit';
import { UpdateBanner } from './ui/Updater';
import { DOWNLOAD_URL, isTauri } from './platform/env';
import { Dashboard } from './pages/Dashboard';
import { Library } from './pages/Library';
import { ImportWizard } from './pages/ImportWizard';
import { TopicWizard } from './pages/TopicWizard';
import { TrackPage } from './pages/TrackPage';
import { LessonPage } from './pages/LessonPage';
import { PracticePage } from './pages/PracticePage';
import { PlanPage } from './pages/PlanPage';
import { SettingsPage } from './pages/SettingsPage';
import { ExamsPage } from './pages/ExamsPage';
import { MockExamPage } from './pages/MockExamPage';
import { Onboarding } from './pages/Onboarding';
import { AccountSetup } from './pages/AccountSetup';
import { GuardianGate } from './pages/GuardianGate';
import { guardianBlocks, useGuardianStatus } from './lib/guardian';
import { localRole, useAccountRole } from './lib/accountType';
import { AchievementsPage } from './pages/AchievementsPage';
import { ClassesPage } from './pages/ClassesPage';
import { PremiumPage } from './pages/PremiumPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ModerationPage } from './pages/ModerationPage';
import { RankingPage } from './pages/RankingPage';
import { MonthlyReportPage } from './pages/MonthlyReportPage';
import { FriendsPage } from './pages/FriendsPage';
import { TeacherPanel } from './pages/TeacherPanel';
import { useSubjectStatsReporter } from './lib/teacher';
import { useWeekXpReporter } from './lib/friends';
import { LoginScreen, loginBypass } from './pages/LoginScreen';
import { cloudConfigured, useSession } from './lib/cloud';
import { useAccountProfile } from './lib/accountProfile';
import { useBackgroundSync, useInitialSync, useSyncStatus } from './lib/sync';
import { useNotifier } from './lib/useNotifier';
import { EssayPage } from './pages/EssayPage';
import { EnemPage } from './pages/EnemPage';
import { t, tk } from './lib/i18n';
import { RestWatcher } from './ui/RestScreen';

const NAV = [
  { to: '/', label: tk('Início'), icon: Home, end: true },
  { to: '/biblioteca', label: tk('Biblioteca'), icon: BookOpen },
  { to: '/turmas', label: tk('Turmas'), icon: Users },
  { to: '/revisar', label: tk('Revisar'), icon: RotateCcw },
  { to: '/provas', label: tk('Provas e simulados'), icon: CalendarCheck },
  { to: '/enem', label: tk('Simulado ENEM'), icon: ClipboardCheck },
  { to: '/redacao', label: tk('Redação ENEM'), icon: PenLine },
  { to: '/conquistas', label: tk('Conquistas'), icon: Trophy },
  { to: '/ranking', label: tk('Ranking'), icon: Medal },
  { to: '/amigos', label: tk('Amigos'), icon: UserPlus },
  { to: '/relatorio', label: tk('Relatório do mês'), icon: BarChart3 },
  { to: '/configuracoes', label: tk('Configurações'), icon: Settings },
];

export function App() {
  const { profile, loading } = useProfile();
  const loc = useLocation();
  const focus = /^\/(licao|praticar|simulado)\//.test(loc.pathname) || loc.pathname === '/revisar';
  const { session, loading: sessionLoading } = useSession();
  const { repo, flush } = useApp();
  const userId = session?.user.id ?? null;
  // Menor de 12 sem autorização do responsável: a conta não é usada (nem sincroniza) até ele autorizar.
  const guardian = useGuardianStatus(userId);
  const guardianBlocked = guardianBlocks(guardian.data?.status);
  const syncOn = cloudConfigured && !!userId && !guardian.isLoading && !guardianBlocked;
  const synced = useInitialSync(repo, flush, userId, syncOn);
  useBackgroundSync(repo, flush, userId, syncOn);
  useWeekXpReporter(repo, userId, syncOn && synced);
  useSubjectStatsReporter(repo, userId, syncOn && synced);
  const accountReady = useAccountProfile(session, synced && !loading);
  const accountRole = useAccountRole(userId);
  // Notificações (ofensiva, estudar, amigos, ranking, professor): só depois do onboarding e do progresso trazido.
  useNotifier(userId, syncOn && synced && profile.onboarded);
  // Música lo-fi ligada da última vez: volta no primeiro toque (o navegador não deixa tocar sozinho).
  useEffect(() => { resumeMusicOnFirstGesture(); }, []);
  if (loading || sessionLoading) return null;
  if (cloudConfigured && !session && !loginBypass) return <LoginScreen />;
  if (session && guardian.isLoading) return null;
  if (!synced || !accountReady)
    return (
      <div className="grid h-full place-items-center text-ink-400">
        <div className="flex items-center gap-3"><span className="size-3 animate-ping rounded-full bg-brand-400" /> {t('Trazendo seu progresso da conta…')}</div>
      </div>
    );
  // Tela de início (tipo de conta): só para quem tem conta e ainda não respondeu; sem internet não trava.
  if (session && !localRole() && accountRole.data && !accountRole.data.error && !accountRole.data.role) return <AccountSetup />;
  if (session && guardianBlocked && guardian.data) return <GuardianGate info={guardian.data} />;
  if (!profile.onboarded) return <Onboarding />;
  return (
    <div className="flex h-full flex-col md:flex-row">
      {!focus && <Sidebar />}
      {!focus && <MobileTopBar />}
      <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
        {!focus && <UpdateBanner />}
        {!focus && <SyncConflictBanner />}
        {/* Troca de tela com um fade curto (a chave é a tela, não os filtros da URL). */}
        <div key={loc.pathname} className="sq-screen h-full">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/biblioteca" element={<Library />} />
          <Route path="/importar" element={<ImportWizard />} />
          <Route path="/estudar" element={<TopicWizard />} />
          <Route path="/trilha/:id" element={<TrackPage />} />
          <Route path="/trilha/:id/plano" element={<PlanPage />} />
          <Route path="/licao/:id" element={<LessonPage />} />
          <Route path="/praticar/:mode" element={<PracticePage />} />
          <Route path="/revisar" element={<PracticePage review />} />
          <Route path="/provas" element={<ExamsPage />} />
          <Route path="/simulado/:id" element={<MockExamPage />} />
          <Route path="/conquistas" element={<AchievementsPage />} />
          <Route path="/configuracoes" element={<SettingsPage />} />
          <Route path="/turmas" element={<ClassesPage />} />
          <Route path="/social" element={<SocialPage />} />
          <Route path="/perfil" element={<ProfilePage />} />
          <Route path="/mais" element={<Navigate to="/perfil" replace />} />
          <Route path="/premium" element={<PremiumPage />} />
          <Route path="/premium/assinar" element={<CheckoutPage />} />
          <Route path="/moderacao" element={<ModerationPage />} />
          <Route path="/ranking" element={<RankingPage />} />
          <Route path="/relatorio" element={<MonthlyReportPage />} />
          <Route path="/amigos" element={<FriendsPage />} />
          <Route path="/turmas/:id/painel" element={<TeacherPanel />} />
          <Route path="/redacao" element={<EssayPage />} />
          <Route path="/enem" element={<EnemPage />} />
        </Routes>
        </div>
      </main>
      {!focus && <MobileTabBar />}
      {/* Tela de descanso: 1 minuto parado fora de lição, exercício, simulado, ENEM e redação. */}
      <RestWatcher enabled={!focus} />
    </div>
  );
}

function Sidebar() {
  const { study } = useApp();
  const { profile } = useProfile();
  const stats = useQuery({ queryKey: ['stats'], queryFn: () => study.stats(profile.dailyGoalMinutes, profile.restWeekdays) });
  const s = stats.data;
  return (
    <aside className="hidden w-60 shrink-0 flex-col overflow-y-auto md:flex [&>*]:shrink-0 border-r border-ink-700 bg-ink-950 px-3 pb-4 pt-6">
      {/* A logo leva de volta para a tela de início. */}
      <NavLink to="/" aria-label={t('Ir para o início')} title={t('Ir para o início')} className="mb-6 flex items-center gap-2.5 rounded-lg px-3 transition-opacity hover:opacity-80">
        <Logo />
        <span className="font-titulo text-[21px] font-extrabold tracking-[-0.015em]">Study Quest</span>
      </NavLink>
      <nav className="flex flex-col gap-0.5">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] transition-colors', isActive ? 'bg-ink-700/80 font-semibold text-ink-100' : 'text-ink-200 hover:bg-ink-800')}>
            <n.icon className="size-[18px]" strokeWidth={1.8} /> {t(n.label)}
          </NavLink>
        ))}
      </nav>
      <NavLink to="/estudar" className="mt-4 flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] font-medium text-brand-400 hover:bg-ink-800">
        <Search className="size-[18px]" strokeWidth={2} /> {t('Estudar um tema')}
      </NavLink>
      <NavLink to="/importar" className="flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] font-medium text-brand-400 hover:bg-ink-800">
        <Plus className="size-[18px]" strokeWidth={2} /> {t('Importar material')}
      </NavLink>
      <PremiumButton className="mt-auto mb-4" />
      <div className="border-t border-ink-700 px-3 pt-4">
        <NavLink to="/configuracoes" className="mb-3 flex items-center gap-2.5 rounded-lg hover:opacity-90" title={t('Trocar avatar')}>
          <Avatar size={32} />
          <span className="truncate text-[13px] font-medium">{profile.name || t('Seu perfil')}</span>
        </NavLink>
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="font-semibold">{t('Nível {n}', { n: s?.level.level ?? 1 })}</span>
          <span className="text-ink-400" title={t('Ofensiva: dias de estudo seguidos (só zera no 3º dia sem estudar)')}>🔥 {s?.fire?.count ?? 0}</span>
        </div>
        <Progress value={s?.level.progress ?? 0} className="mt-2.5" />
        <div className="mt-2 text-xs text-ink-400">
          {s ? t('{xp} de {total} XP para o nível {nivel}', { xp: s.xpTotal - s.level.current, total: s.level.next - s.level.current, nivel: s.level.level + 1 }) : ' '}
        </div>
        <ThemeToggle />
        <MusicToggle />
        {!isTauri && <DownloadLink className="flex min-h-8 w-full items-center gap-2 rounded-lg py-1 text-left text-[13px] leading-tight text-ink-300 hover:text-ink-100 [&>svg]:shrink-0" />}
      </div>
    </aside>
  );
}

/** "Torne-se Premium" (ou "Premium ativo" para quem já assinou). Abre a página do Premium. */
function PremiumButton({ className, compact }: { className?: string; compact?: boolean }) {
  const plan = usePlan();
  usePremiumOffer(); // mantém em dia se o Premium grátis está ligado (os botões de Premium do app dependem disso)
  if (compact) {
    return (
      <NavLink to="/premium" aria-label={plan ? t('Premium ativo') : t('Torne-se Premium')} className={cx('inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3 font-titulo text-[14px] font-bold', plan ? 'text-xp-500' : 'bg-brand-500 text-on-brand')}>
        {plan ? <><Crown className="size-4" /> Premium</> : t('Seja Premium')}
      </NavLink>
    );
  }
  return (
    <NavLink to="/premium" className={cx('flex items-center gap-3 rounded-[10px] px-3 py-2.5 font-titulo text-[16px] font-bold transition-colors', plan ? 'text-xp-500 hover:bg-ink-800' : 'bg-brand-500 text-on-brand hover:bg-brand-600', className)}>
      <Crown className="size-[18px]" strokeWidth={2} /> {plan ? t('Premium ativo') : t('Torne-se Premium')}
    </NavLink>
  );
}

/** Only in the web version: the downloaded app runs offline, faster, and with your own AI. */
function DownloadLink({ className }: { className: string }) {
  return (
    <a href={DOWNLOAD_URL} target="_blank" rel="noopener" className={className} title={t('Baixar o app (Windows, Mac, Linux, Android)')}>
      <Download className="size-4" /> {t('Baixar o app')}
    </a>
  );
}

function ThemeToggle() {
  const { resolved, setChoice } = useTheme();
  const dark = resolved === 'dark';
  return (
    <button type="button" onClick={() => setChoice(dark ? 'light' : 'dark')} className="mt-4 flex min-h-8 w-full items-center gap-2 rounded-lg py-1 text-left text-[13px] leading-tight text-ink-300 hover:text-ink-100 [&>svg]:shrink-0">
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />} {dark ? t('Usar tema claro') : t('Usar tema escuro')}
    </button>
  );
}

/** Música lo-fi de fundo (feita pelo próprio app, sem direito autoral). */
function MusicToggle() {
  const { on, toggle } = useMusic();
  return (
    <button type="button" role="switch" aria-checked={on} onClick={toggle} className="flex min-h-8 w-full items-center gap-2 rounded-lg py-1 text-left text-[13px] leading-tight text-ink-300 hover:text-ink-100 [&>svg]:shrink-0">
      {on ? <Music2 className="size-4 text-brand-400" /> : <VolumeX className="size-4" />} {on ? t('Desligar música lo-fi') : t('Ligar música lo-fi')}
    </button>
  );
}

function MusicIcon() {
  const { on, toggle } = useMusic();
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={on ? t('Desligar música lo-fi') : t('Ligar música lo-fi')} onClick={toggle}
      className={cx('rounded-full p-2 hover:bg-ink-800', on ? 'text-brand-400' : 'text-ink-300')}>
      {on ? <Music2 className="size-5" /> : <VolumeX className="size-5" />}
    </button>
  );
}

// ── Celular: barra de cima e abas embaixo (telas estreitas) ─────────────────
// Sem a aba "Mais": tudo fica a no máximo um toque de uma aba. Atalhos grandes no Início (Dashboard),
// Ranking/Amigos/Conquistas em Social, Premium/Relatório/Configurações em Perfil.
// `also`: outras telas em que a aba fica acesa.
const TABS = [
  { to: '/', label: tk('Início'), icon: Home, end: true, also: ['/estudar', '/provas', '/enem', '/redacao', '/importar'] },
  { to: '/biblioteca', label: tk('Biblioteca'), icon: BookOpen, also: ['/trilha'] },
  { to: '/turmas', label: tk('Turmas'), icon: Users },
  { to: '/social', label: tk('Social'), icon: Trophy, also: ['/ranking', '/amigos', '/conquistas'] },
  { to: '/perfil', label: tk('Perfil'), icon: UserRound, also: ['/premium', '/relatorio', '/configuracoes', '/moderacao'] },
];

function MobileTopBar() {
  return (
    <div className="flex shrink-0 items-center gap-2.5 border-b border-ink-700 bg-ink-950 pb-2.5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.625rem,env(safe-area-inset-top))] md:hidden">
      <NavLink to="/" aria-label={t('Ir para o início')} className="flex min-w-0 flex-1 items-center gap-2.5 active:opacity-70">
        <Logo size={24} />
        <span className="truncate font-titulo text-[18px] font-extrabold tracking-[-0.02em]">Study Quest</span>
      </NavLink>
      <PremiumButton compact />
      <MusicIcon />
      <ThemeIcon />
    </div>
  );
}

function MobileTabBar() {
  const { pathname } = useLocation();
  const on = (t: (typeof TABS)[number]) =>
    (t.end ? pathname === t.to : pathname === t.to || pathname.startsWith(`${t.to}/`)) || !!t.also?.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return (
    <nav aria-label={t('Navegação')} className="grid shrink-0 grid-cols-5 border-t border-ink-700 bg-ink-950 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] md:hidden">
      {TABS.map((n) => {
        const isActive = on(n);
        return (
          <NavLink key={n.to} to={n.to} end={n.end} aria-current={isActive ? 'page' : undefined} className={cx('group flex h-[60px] flex-col items-center justify-center gap-1 text-[11px] leading-none', isActive ? 'font-semibold text-brand-500' : 'text-ink-400')}>
            <span className={cx('grid h-7 w-14 place-items-center rounded-full transition-colors', isActive && 'bg-brand-500/15')}>
              {/* Sem transform aqui: ícone com transform aparece por cima das janelas que abrem de baixo. */}
              <n.icon className={isActive ? 'size-6' : 'size-[22px]'} strokeWidth={isActive ? 2.2 : 1.8} />
            </span>
            {t(n.label)}
          </NavLink>
        );
      })}
    </nav>
  );
}

function ThemeIcon() {
  const { resolved, setChoice } = useTheme();
  const dark = resolved === 'dark';
  return (
    <button type="button" aria-label={dark ? t('Usar tema claro') : t('Usar tema escuro')} onClick={() => setChoice(dark ? 'light' : 'dark')} className="rounded-full p-2 text-ink-300 hover:bg-ink-800">
      {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  );
}

const SOCIAL = [
  { id: 'ranking', label: tk('Ranking'), icon: Medal },
  { id: 'amigos', label: tk('Amigos'), icon: UserPlus },
  { id: 'conquistas', label: tk('Conquistas'), icon: Trophy },
] as const;

/** Aba Social (celular): Ranking, Amigos e Conquistas na mesma tela, trocando pelo seletor de cima. */
function SocialPage() {
  const [params, setParams] = useSearchParams();
  const ver = SOCIAL.find((x) => x.id === params.get('ver'))?.id ?? 'ranking';
  return (
    <div>
      <div role="tablist" aria-label={t('Social')} className="mx-auto flex max-w-3xl gap-1 px-4 pt-4 sm:px-8">
        {SOCIAL.map((x) => (
          <button key={x.id} role="tab" aria-selected={ver === x.id} onClick={() => setParams({ ver: x.id }, { replace: true })}
            className={cx('flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-[14px] font-medium transition-colors', ver === x.id ? 'bg-brand-500/15 text-brand-500' : 'text-ink-300 hover:bg-ink-800')}>
            <x.icon className="size-4" /> {t(x.label)}
          </button>
        ))}
      </div>
      <div key={ver} className="sq-screen">
        {ver === 'ranking' ? <RankingPage /> : ver === 'amigos' ? <FriendsPage /> : <AchievementsPage />}
      </div>
    </div>
  );
}

/** Aba Perfil (celular): quem você é, nível e ofensiva, e o resto do app (Premium, relatório, configurações). */
function ProfilePage() {
  const { study } = useApp();
  const { profile } = useProfile();
  const stats = useQuery({ queryKey: ['stats'], queryFn: () => study.stats(profile.dailyGoalMinutes, profile.restWeekdays) });
  const s = stats.data;
  const items = [
    { to: '/premium', label: t('Premium e estatísticas'), icon: Crown },
    { to: '/relatorio', label: t('Relatório do mês'), icon: BarChart3 },
    { to: '/configuracoes', label: t('Configurações'), icon: Settings },
  ];
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-6">
      <NavLink to="/configuracoes" className="flex items-center gap-3 rounded-2xl bg-ink-850 p-4">
        <Avatar size={52} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[17px] font-semibold">{profile.name || t('Seu perfil')}</div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-300">{t('Nível {n}', { n: s?.level.level ?? 1 })}</span>
            <span className="text-ink-400">🔥 {s?.fire?.count ?? 0}</span>
          </div>
          <Progress value={s?.level.progress ?? 0} className="mt-2" />
        </div>
      </NavLink>
      <nav className="overflow-hidden rounded-lg border border-ink-700 bg-folha">
        {items.map((n) => (
          <NavLink key={n.to} to={n.to} className="flex h-12 items-center gap-3 border-b border-ink-700 px-4 text-[15px] last:border-0 hover:bg-ink-800">
            <n.icon className="size-5 text-ink-300" strokeWidth={1.8} /> <span className="flex-1">{n.label}</span> <ChevronRight className="size-4 text-ink-500" />
          </NavLink>
        ))}
        {!isTauri && <DownloadLink className="flex h-12 items-center gap-3 border-t border-ink-700 px-4 text-[15px] hover:bg-ink-800 [&>svg]:size-5 [&>svg]:text-ink-300" />}
      </nav>
    </div>
  );
}

/** Avisa quando o progresso do aparelho e o da conta mudaram ao mesmo tempo. */
function SyncConflictBanner() {
  const s = useSyncStatus();
  if (s.state !== 'conflict') return null;
  return (
    <div className="border-b border-xp-500/40 bg-xp-500/10 px-4 py-2 text-sm">
      {s.message}{' '}
      <NavLink to="/configuracoes" className="font-medium underline">{t('Escolher em Configurações')}</NavLink>
    </div>
  );
}
