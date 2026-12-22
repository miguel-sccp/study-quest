import { describe, expect, it } from 'vitest';
import { streakReminder } from './streakReminder';

describe('lembrete da ofensiva', () => {
  it('só aparece a partir das 20h, com ofensiva acesa e meta não cumprida', () => {
    expect(streakReminder(19, { count: 5, daysLeft: 0 }, false)).toBeNull();
    expect(streakReminder(20, { count: 5, daysLeft: 0 }, true)).toBeNull();
    expect(streakReminder(21, { count: 0, daysLeft: 0 }, false)).toBeNull();
    expect(streakReminder(20, { count: 5, daysLeft: 0 }, false)).toMatch(/não perder sua ofensiva de 5 dias/);
    expect(streakReminder(22, { count: 1, daysLeft: 2 }, false)).toMatch(/1 dia continua/);
  });
});
