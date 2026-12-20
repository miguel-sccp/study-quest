import { describe, expect, it } from 'vitest';
import { challengeStandings, daysLeftInWeek, lastWeekWinner, weekStart, type FriendRow } from './friends';

const row = (name: string, status: FriendRow['status'], weekXp: number, lastWeekXp = 0): FriendRow => ({ userId: name, name, username: name.toLowerCase(), status, weekXp, lastWeekXp });

describe('desafio semanal', () => {
  it('a semana começa na segunda', () => {
    const sab = new Date(2026, 11, 19, 23, 30); // sábado
    expect(weekStart(sab)).toEqual(new Date(2026, 11, 14));
    const seg = new Date(2026, 11, 14, 8, 0);
    expect(weekStart(seg)).toEqual(new Date(2026, 11, 14));
    const dom = new Date(2026, 11, 20, 10, 0);
    expect(weekStart(dom)).toEqual(new Date(2026, 11, 14));
  });

  it('conta os dias que faltam', () => {
    expect(daysLeftInWeek(new Date(2026, 11, 14))).toBe(7);
    expect(daysLeftInWeek(new Date(2026, 11, 20))).toBe(1);
  });

  it('ordena você e os amigos pelo XP da semana, sem pedidos pendentes', () => {
    const rows = [row('Eu', 'eu', 300), row('Ana', 'amigo', 500), row('Bia', 'recebido', 900), row('Caio', 'enviado', 100)];
    expect(challengeStandings(rows).map((r) => r.name)).toEqual(['Ana', 'Eu']);
  });

  it('mostra o vencedor da semana passada só quando há amigos e XP', () => {
    expect(lastWeekWinner([row('Eu', 'eu', 0, 50)])).toBeNull();
    expect(lastWeekWinner([row('Eu', 'eu', 0, 50), row('Ana', 'amigo', 0, 80)])?.name).toBe('Ana');
    expect(lastWeekWinner([row('Eu', 'eu', 0, 0), row('Ana', 'amigo', 0, 0)])).toBeNull();
  });
});
