/**
 * Notificações (0.2.4): ofensiva, lembrete de estudar, amigos, ranking e professor.
 * Aqui fica só a lógica pura (testada) e o que fica guardado no aparelho.
 * Quem entrega a notificação é platform/notify.ts; quem confere de tempos em tempos é lib/useNotifier.ts.
 */
import { localDayKey } from '@sq/core';
import { streakReminder, REMINDER_HOUR } from './streakReminder';
import type { FriendRow } from './friends';
import { fmtNum, t, tk, tn } from './i18n';

export type NotifKind = 'streak' | 'lessons' | 'friends' | 'ranking' | 'teacher';

export interface NotifPrefs {
  /** Chave geral (só liga depois que o sistema deu permissão). */
  on: boolean;
  streak: boolean;
  lessons: boolean;
  /** Hora do lembrete de estudar (0-23). */
  lessonHour: number;
  friends: boolean;
  ranking: boolean;
  teacher: boolean;
}

export const DEFAULT_NOTIF_PREFS: NotifPrefs = { on: false, streak: true, lessons: true, lessonHour: 18, friends: true, ranking: true, teacher: true };

export const NOTIF_KINDS: { id: NotifKind; label: string; hint: string }[] = [
  { id: 'streak', label: tk('Ofensiva'), hint: tk('Às 20h, se a ofensiva estiver para apagar.') },
  { id: 'lessons', label: tk('Lembrete de estudar'), hint: tk('No horário que você escolher, se ainda não estudou no dia.') },
  { id: 'friends', label: tk('Amigos'), hint: tk('Pedido de amizade, pedido aceito e amigo que passou você na semana.') },
  { id: 'ranking', label: tk('Ranking'), hint: tk('Quando alguém passa você no ranking.') },
  { id: 'teacher', label: tk('Professor'), hint: tk('Atividade nova na turma e nota lançada.') },
];

export interface Notice {
  kind: NotifKind;
  /** Não repete a mesma chave (ex.: "streak:2026-12-24"). */
  key: string;
  title: string;
  body: string;
  /** Tela que abre ao tocar. */
  to: string;
}

// ── Lembretes de horário ─────────────────────────────────────────────────────

export interface DayStats {
  fire: { count: number; daysLeft: number };
  goalMetToday: boolean;
  minutesToday: number;
  /** Hoje é dia de descanso escolhido pelo aluno. */
  restDay: boolean;
}

/** Ofensiva e lembrete de estudar que valem agora (o chamador tira os que já foram mostrados). */
export function timeNotices(now: Date, prefs: NotifPrefs, s: DayStats): Notice[] {
  if (!prefs.on) return [];
  const day = localDayKey(now);
  const hour = now.getHours();
  const out: Notice[] = [];
  const streakText = prefs.streak ? streakReminder(hour, s.fire, s.goalMetToday) : null;
  if (streakText) out.push({ kind: 'streak', key: `streak:${day}`, title: t('Sua ofensiva 🔥'), body: streakText, to: '/' });
  // Lembrete de estudar: no horário escolhido, se não estudou nada hoje (e não é dia de descanso).
  // Se a ofensiva já avisou agora, não manda dois avisos juntos.
  if (prefs.lessons && !s.restDay && hour >= prefs.lessonHour && s.minutesToday === 0 && !streakText) {
    out.push({ kind: 'lessons', key: `lessons:${day}`, title: t('Bora estudar?'), body: lessonBody(s.fire.count), to: '/' });
  }
  return out;
}

const lessonBody = (fire: number) =>
  fire > 0
    ? tn(fire, 'Uma lição rapidinha já conta pro dia e mantém sua ofensiva de {n} dia.', 'Uma lição rapidinha já conta pro dia e mantém sua ofensiva de {n} dias.')
    : t('Uma lição de 10 minutos já conta pro dia. Que tal agora?');

/** Próximo horário de cada lembrete (para o Android agendar com o app fechado). */
export interface PlannedReminder { kind: 'streak' | 'lessons'; at: Date; title: string; body: string }

export function planReminders(now: Date, prefs: NotifPrefs, s: DayStats, restWeekdays: number[]): PlannedReminder[] {
  if (!prefs.on) return [];
  const out: PlannedReminder[] = [];
  const nextAt = (hour: number, doneToday: boolean) => {
    const d = new Date(now);
    d.setHours(hour, 0, 0, 0);
    if (doneToday || d <= now) d.setDate(d.getDate() + 1);
    for (let k = 0; k < 7 && restWeekdays.includes(d.getDay()); k++) d.setDate(d.getDate() + 1);
    return d;
  };
  if (prefs.streak && s.fire.count > 0) {
    const body = tn(s.fire.count, 'Estude hoje para não perder sua ofensiva de {n} dia.', 'Estude hoje para não perder sua ofensiva de {n} dias.');
    out.push({ kind: 'streak', at: nextAt(REMINDER_HOUR, s.goalMetToday), title: t('Sua ofensiva 🔥'), body });
  }
  if (prefs.lessons) {
    out.push({ kind: 'lessons', at: nextAt(prefs.lessonHour, s.minutesToday > 0), title: t('Bora estudar?'), body: lessonBody(s.fire.count) });
  }
  return out;
}

// ── O que veio da conta (amigos, ranking, professor) ─────────────────────────

export interface CloudSnapshot {
  /** Situação de cada pessoa na lista de amigos. */
  friends: Record<string, FriendRow['status']>;
  /** Amigos com mais XP que você nesta semana. */
  friendsAhead: string[];
  rankPos: number | null;
  activities: string[];
  /** Nota de cada atividade (id → nota). */
  grades: Record<string, number>;
}

const name = (r: { name: string; username: string | null }) => r.name.trim() || (r.username ? `@${r.username}` : t('Alguém'));

export function friendNotices(prev: CloudSnapshot | null, rows: FriendRow[]): Notice[] {
  if (!prev) return [];
  const out: Notice[] = [];
  const me = rows.find((r) => r.status === 'eu');
  for (const r of rows) {
    const was = prev.friends[r.userId];
    if (r.status === 'recebido' && was !== 'recebido')
      out.push({ kind: 'friends', key: `friend-req:${r.userId}`, title: t('Pedido de amizade'), body: t('{nome} quer ser seu amigo no Study Quest.', { nome: name(r) }), to: '/social?ver=amigos' });
    if (r.status === 'amigo' && was === 'enviado')
      out.push({ kind: 'friends', key: `friend-ok:${r.userId}`, title: t('Pedido aceito'), body: t('{nome} aceitou seu pedido de amizade.', { nome: name(r) }), to: '/social?ver=amigos' });
    if (me && r.status === 'amigo' && was === 'amigo' && r.weekXp > me.weekXp && me.weekXp > 0 && !prev.friendsAhead.includes(r.userId))
      out.push({ kind: 'friends', key: `friend-pass:${r.userId}:${me.weekXp}`, title: t('Desafio da semana'), body: t('{nome} passou você no desafio da semana. Bora recuperar?', { nome: name(r) }), to: '/social?ver=amigos' });
  }
  return out;
}

export function friendsAhead(rows: FriendRow[]): string[] {
  const me = rows.find((r) => r.status === 'eu');
  if (!me) return [];
  return rows.filter((r) => r.status === 'amigo' && r.weekXp > me.weekXp).map((r) => r.userId);
}

export function rankingNotice(prevPos: number | null | undefined, pos: number | null, above: string | null): Notice | null {
  if (!prevPos || !pos || pos <= prevPos) return null;
  return {
    kind: 'ranking',
    key: `rank:${prevPos}->${pos}:${localDayKey(new Date())}`,
    title: t('Ranking'),
    body: above
      ? t('{nome} passou você no ranking. Agora você está em {pos}º lugar.', { nome: above, pos })
      : t('Passaram você no ranking. Agora você está em {pos}º lugar.', { pos }),
    to: '/social?ver=ranking',
  };
}

export interface ActivityLite { id: string; title: string; className: string }
export interface GradeLite { activityId: string; title: string; className: string; grade: number; points: number | null }

// Sem separador de milhar e com todas as casas decimais (como String(n)), só trocando o ponto pela vírgula do idioma.
const fmtScore = (n: number) => fmtNum(n, { useGrouping: false, maximumFractionDigits: 20 });
const fmtGrade = (g: GradeLite) => (g.points != null ? t('{nota} de {total}', { nota: fmtScore(g.grade), total: fmtScore(g.points) }) : fmtScore(g.grade));

export function teacherNotices(prev: CloudSnapshot | null, acts: ActivityLite[], grades: GradeLite[]): Notice[] {
  if (!prev) return [];
  const out: Notice[] = [];
  const fresh = acts.filter((a) => !prev.activities.includes(a.id));
  if (fresh.length === 1) {
    const a = fresh[0]!;
    out.push({ kind: 'teacher', key: `act:${a.id}`, title: t('Atividade nova · {turma}', { turma: a.className }), body: a.title, to: '/turmas' });
  } else if (fresh.length > 1) {
    out.push({ kind: 'teacher', key: `act:${fresh.map((a) => a.id).sort().join(',')}`, title: t('Atividades novas'), body: tn(fresh.length, '{n} atividade nova nas suas turmas.', '{n} atividades novas nas suas turmas.'), to: '/turmas' });
  }
  const graded = grades.filter((g) => prev.grades[g.activityId] !== g.grade);
  if (graded.length === 1) {
    const g = graded[0]!;
    out.push({ kind: 'teacher', key: `grade:${g.activityId}:${g.grade}`, title: t('Nota lançada · {turma}', { turma: g.className }), body: `${g.title}: ${fmtGrade(g)}`, to: '/turmas' });
  } else if (graded.length > 1) {
    out.push({ kind: 'teacher', key: `grade:${graded.map((g) => `${g.activityId}=${g.grade}`).sort().join(',')}`, title: t('Notas lançadas'), body: tn(graded.length, '{n} nota nova nas suas turmas.', '{n} notas novas nas suas turmas.'), to: '/turmas' });
  }
  return out;
}

/** Só o que o aluno deixou ligado e ainda não foi mostrado. */
export function filterNotices(list: Notice[], prefs: NotifPrefs, shown: string[]): Notice[] {
  if (!prefs.on) return [];
  return list.filter((n) => prefs[n.kind] && !shown.includes(n.key));
}

// ── Guardado no aparelho (cada aparelho tem a sua permissão) ─────────────────

const PREFS_KEY = 'sq-notif-prefs';
const SHOWN_KEY = 'sq-notif-shown';
const SNAP_KEY = 'sq-notif-snapshot:';
const listeners = new Set<() => void>();
let cached: NotifPrefs | null = null;

export function loadNotifPrefs(): NotifPrefs {
  if (cached) return cached;
  try {
    cached = { ...DEFAULT_NOTIF_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') };
  } catch {
    cached = { ...DEFAULT_NOTIF_PREFS };
  }
  return cached!;
}
export function saveNotifPrefs(p: Partial<NotifPrefs>) {
  cached = { ...loadNotifPrefs(), ...p };
  localStorage.setItem(PREFS_KEY, JSON.stringify(cached));
  listeners.forEach((l) => l());
}
export function onNotifPrefsChange(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function shownKeys(): string[] {
  try { return JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '[]'); } catch { return []; }
}
export function markShown(keys: string[]) {
  if (!keys.length) return;
  localStorage.setItem(SHOWN_KEY, JSON.stringify([...shownKeys(), ...keys].slice(-80)));
}
export function loadSnapshot(userId: string): CloudSnapshot | null {
  try { return JSON.parse(localStorage.getItem(SNAP_KEY + userId) ?? 'null'); } catch { return null; }
}
export function saveSnapshot(userId: string, s: CloudSnapshot) {
  localStorage.setItem(SNAP_KEY + userId, JSON.stringify(s));
}
