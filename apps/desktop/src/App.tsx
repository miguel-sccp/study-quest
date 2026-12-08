import { NavLink, Route, Routes, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarCheck, Flame, Home, RotateCcw, Settings, Trophy, Upload, GraduationCap } from 'lucide-react';
import { useApp } from './lib/app';
import { useProfile } from './lib/settings';
import { cx, Progress } from './ui/kit';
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
    <aside className="flex w-60 shrink-0 flex-col border-r border-ink-700/70 bg-ink-950/60 px-3 py-4">
      <div className="mb-6 flex items-center gap-2.5 px-2">
        <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-ink-950 shadow-[0_2px_0_0_var(--color-brand-600)]">
          <GraduationCap className="size-5" strokeWidth={2.4} />
        </div>
        <div>
          <div className="text-[15px] font-bold leading-tight tracking-tight">Study Quest</div>
          <div className="text-[11px] text-ink-400">{profile.name ? `Olá, ${profile.name}` : 'Seu estudo, seu ritmo'}</div>
        </div>
      </div>
      <NavLink to="/importar" className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-brand-500/40 bg-brand-500/10 py-2.5 text-sm font-semibold text-brand-300 hover:bg-brand-500/20">
        <Upload className="size-4" /> Importar material
      </NavLink>
      <nav className="flex flex-col gap-0.5">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors', isActive ? 'bg-ink-700/80 text-ink-100' : 'text-ink-300 hover:bg-ink-800 hover:text-ink-100')}>
            <n.icon className="size-[18px]" /> {n.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto space-y-3 rounded-2xl border border-ink-700/70 bg-ink-850 p-3.5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold">Nível {s?.level.level ?? 1}</span>
          <span className="flex items-center gap-1 font-semibold text-xp-400" title="Sequência de dias com a meta cumprida">
            <Flame className={cx('size-4', s?.streak ? 'fill-xp-500/40' : 'opacity-50')} /> {s?.streak ?? 0}
          </span>
        </div>
        <Progress value={s?.level.progress ?? 0} color="xp" />
        <div className="text-[11px] text-ink-400">
          {s ? `${s.xpTotal - s.level.current} / ${s.level.next - s.level.current} XP para o nível ${s.level.level + 1}` : '…'}
        </div>
      </div>
    </aside>
  );
}
