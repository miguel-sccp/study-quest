import { NavLink, Route, Routes, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarCheck, Home, Moon, Plus, RotateCcw, Settings, Sun, Trophy } from 'lucide-react';
import { useTheme } from './lib/theme';
import { useApp } from './lib/app';
import { useProfile } from './lib/settings';
import { cx, Logo, Progress } from './ui/kit';
import { UpdateBanner } from './ui/Updater';
import { Dashboard } from './pages/Dashboard';
import { Library } from './pages/Library';
import { ImportWizard } from './pages/ImportWizard';
import { TrackPage } from './pages/TrackPage';
import { LessonPage } from './pages/LessonPage';
import { PracticePage } from './pages/PracticePage';
import { PlanPage } from './pages/PlanPage';
import { SettingsPage } from './pages/SettingsPage';
import { ExamsPage } from './pages/ExamsPage';
import { MockExamPage } from './pages/MockExamPage';
import { Onboarding } from './pages/Onboarding';
import { AchievementsPage } from './pages/AchievementsPage';

const NAV = [
  { to: '/', label: 'Início', icon: Home, end: true },
  { to: '/biblioteca', label: 'Biblioteca', icon: BookOpen },
  { to: '/revisar', label: 'Revisar', icon: RotateCcw },
  { to: '/provas', label: 'Provas e simulados', icon: CalendarCheck },
  { to: '/conquistas', label: 'Conquistas', icon: Trophy },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
];

export function App() {
  const { profile, loading } = useProfile();
  const loc = useLocation();
  const focus = /^\/(licao|praticar|simulado)\//.test(loc.pathname) || loc.pathname === '/revisar';
  if (loading) return null;
  if (!profile.onboarded) return <Onboarding />;
  return (
    <div className="flex h-full">
      {!focus && <Sidebar />}
      <main className="min-w-0 flex-1 overflow-y-auto">
        {!focus && <UpdateBanner />}
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/biblioteca" element={<Library />} />
          <Route path="/importar" element={<ImportWizard />} />
          <Route path="/trilha/:id" element={<TrackPage />} />
          <Route path="/trilha/:id/plano" element={<PlanPage />} />
          <Route path="/licao/:id" element={<LessonPage />} />
          <Route path="/praticar/:mode" element={<PracticePage />} />
          <Route path="/revisar" element={<PracticePage review />} />
          <Route path="/provas" element={<ExamsPage />} />
          <Route path="/simulado/:id" element={<MockExamPage />} />
          <Route path="/conquistas" element={<AchievementsPage />} />
          <Route path="/configuracoes" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
}

function Sidebar() {
  const { study } = useApp();
  const { profile } = useProfile();
  const stats = useQuery({ queryKey: ['stats'], queryFn: () => study.stats(profile.dailyGoalMinutes, profile.restWeekdays) });
  const s = stats.data;
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-ink-700 bg-ink-950 px-3 pb-4 pt-6">
      <div className="mb-6 flex items-center gap-2.5 px-3">
        <Logo />
        <span className="text-[16px] font-semibold tracking-tight">Study Quest</span>
      </div>
      <nav className="flex flex-col gap-0.5">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] transition-colors', isActive ? 'bg-ink-700/80 font-semibold text-ink-100' : 'text-ink-200 hover:bg-ink-800')}>
            <n.icon className="size-[18px]" strokeWidth={1.8} /> {n.label}
          </NavLink>
        ))}
      </nav>
      <NavLink to="/importar" className="mt-4 flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] font-medium text-brand-400 hover:bg-ink-800">
        <Plus className="size-[18px]" strokeWidth={2} /> Importar material
      </NavLink>
      <div className="mt-auto border-t border-ink-700 px-3 pt-4">
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="font-semibold">Nível {s?.level.level ?? 1}</span>
          <span className="text-ink-400" title="Sequência de dias com a meta cumprida">{s?.streak ?? 0} {s?.streak === 1 ? 'dia seguido' : 'dias seguidos'}</span>
        </div>
        <Progress value={s?.level.progress ?? 0} className="mt-2.5" />
        <div className="mt-2 text-xs text-ink-400">
          {s ? `${s.xpTotal - s.level.current} de ${s.level.next - s.level.current} XP para o nível ${s.level.level + 1}` : ' '}
        </div>
        <ThemeToggle />
      </div>
    </aside>
  );
}

function ThemeToggle() {
  const { resolved, setChoice } = useTheme();
  const dark = resolved === 'dark';
  return (
    <button type="button" onClick={() => setChoice(dark ? 'light' : 'dark')} className="mt-4 flex h-8 w-full items-center gap-2 rounded-lg text-[13px] text-ink-300 hover:text-ink-100">
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />} {dark ? 'Usar tema claro' : 'Usar tema escuro'}
    </button>
  );
}
