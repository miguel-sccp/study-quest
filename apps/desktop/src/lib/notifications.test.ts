import { describe, expect, it } from 'vitest';
import type { FriendRow } from './friends';
import {
  DEFAULT_NOTIF_PREFS, filterNotices, friendNotices, friendsAhead, planReminders, rankingNotice, teacherNotices, timeNotices, type CloudSnapshot,
} from './notifications';

const ON = { ...DEFAULT_NOTIF_PREFS, on: true };
const at = (h: number, m = 0) => new Date(2026, 11, 24, h, m); // quinta-feira
const day = (o: Partial<{ fire: number; daysLeft: number; goal: boolean; min: number; rest: boolean }> = {}) => ({
  fire: { count: o.fire ?? 5, daysLeft: o.daysLeft ?? 0 }, goalMetToday: o.goal ?? false, minutesToday: o.min ?? 0, restDay: o.rest ?? false,
});
const snap = (p: Partial<CloudSnapshot> = {}): CloudSnapshot => ({ friends: {}, friendsAhead: [], rankPos: null, activities: [], grades: {}, ...p });
const row = (userId: string, status: FriendRow['status'], weekXp = 0): FriendRow => ({ userId, name: userId.toUpperCase(), username: null, status, weekXp, lastWeekXp: 0 });

describe('lembretes de horário', () => {
  it('desligado não avisa nada', () => {
    expect(timeNotices(at(21), DEFAULT_NOTIF_PREFS, day())).toEqual([]);
  });
  it('ofensiva às 20h quando a meta não foi cumprida', () => {
    const n = timeNotices(at(20, 5), ON, day());
    expect(n.map((x) => x.kind)).toEqual(['streak']);
    expect(n[0]!.key).toBe('streak:2026-12-24');
    expect(timeNotices(at(19), ON, day({ min: 5 }))).toEqual([]);
    expect(timeNotices(at(21), ON, day({ goal: true, min: 40 }))).toEqual([]);
  });
  it('lembrete de estudar no horário escolhido, se não estudou nada', () => {
    expect(timeNotices(at(18), ON, day({ fire: 0 })).map((x) => x.kind)).toEqual(['lessons']);
    expect(timeNotices(at(17), ON, day({ fire: 0 }))).toEqual([]);
    expect(timeNotices(at(18), ON, day({ fire: 0, min: 3 }))).toEqual([]);
    expect(timeNotices(at(18), ON, day({ fire: 0, rest: true }))).toEqual([]);
  });
  it('não manda os dois juntos', () => {
    expect(timeNotices(at(20), ON, day()).map((x) => x.kind)).toEqual(['streak']);
  });
  it('agenda o próximo horário (hoje ou amanhã) pulando dias de descanso', () => {
    const p = planReminders(at(10), ON, day(), []);
    expect(p.find((x) => x.kind === 'streak')!.at).toEqual(at(20));
    expect(p.find((x) => x.kind === 'lessons')!.at).toEqual(at(18));
    const done = planReminders(at(10), ON, day({ goal: true, min: 30 }), [5]); // sexta é descanso
    expect(done.find((x) => x.kind === 'streak')!.at).toEqual(new Date(2026, 11, 26, 20)); // pula sexta
    expect(planReminders(at(21), ON, day({ fire: 0 }), []).map((x) => x.kind)).toEqual(['lessons']);
  });
});

describe('amigos, ranking e professor', () => {
  it('primeira olhada só guarda, não avisa', () => {
    expect(friendNotices(null, [row('a', 'recebido')])).toEqual([]);
    expect(teacherNotices(null, [{ id: '1', title: 'T', className: 'C' }], [])).toEqual([]);
  });
  it('pedido novo, pedido aceito e amigo que passou na semana', () => {
    const prev = snap({ friends: { b: 'enviado', c: 'amigo' }, friendsAhead: [] });
    const rows = [row('me', 'eu', 50), row('a', 'recebido'), row('b', 'amigo'), row('c', 'amigo', 80)];
    const n = friendNotices(prev, rows);
    expect(n.map((x) => x.key.split(':')[0])).toEqual(['friend-req', 'friend-ok', 'friend-pass']);
    expect(friendsAhead(rows)).toEqual(['c']);
    expect(friendNotices(snap({ friends: { c: 'amigo' }, friendsAhead: ['c'] }), [row('me', 'eu', 50), row('c', 'amigo', 80)]).length).toBe(0);
  });
  it('ranking só quando a posição piora', () => {
    expect(rankingNotice(3, 4, 'Ana')!.body).toContain('Ana passou você');
    expect(rankingNotice(3, 2, 'Ana')).toBeNull();
    expect(rankingNotice(null, 4, 'Ana')).toBeNull();
  });
  it('atividade nova e nota lançada (junta quando são várias)', () => {
    const prev = snap({ activities: ['1'], grades: { x: 5 } });
    const one = teacherNotices(prev, [{ id: '1', title: 'A', className: '9A' }, { id: '2', title: 'Lista 3', className: '9A' }], [{ activityId: 'x', title: 'Prova', className: '9A', grade: 7.5, points: 10 }]);
    expect(one.map((n) => n.title)).toEqual(['Atividade nova · 9A', 'Nota lançada · 9A']);
    expect(one[1]!.body).toBe('Prova: 7,5 de 10');
    const many = teacherNotices(snap(), [{ id: '1', title: 'A', className: 'C' }, { id: '2', title: 'B', className: 'C' }], []);
    expect(many).toHaveLength(1);
    expect(many[0]!.body).toContain('2 atividades');
  });
  it('filtra o que está desligado e o que já foi mostrado', () => {
    const list = [
      { kind: 'ranking' as const, key: 'r1', title: '', body: '', to: '/' },
      { kind: 'friends' as const, key: 'f1', title: '', body: '', to: '/' },
    ];
    expect(filterNotices(list, { ...ON, ranking: false }, ['f1'])).toEqual([]);
    expect(filterNotices(list, ON, []).length).toBe(2);
  });
});
