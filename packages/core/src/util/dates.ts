import type { DateOnly } from '../domain/types';

/** Quantos minutos fazem um dia contar como "dia de estudo" (ofensiva, calendário, estatísticas e molduras). */
export const STUDY_DAY_MINUTES = 1;
/** Dias em que a pessoa estudou de verdade. Toda tela que conta dias usa esta conta, para os números baterem. */
export function studiedDays(minutesByDay: Iterable<[DateOnly, number]>): Set<DateOnly> {
  return new Set([...minutesByDay].filter(([, m]) => m >= STUDY_DAY_MINUTES).map(([d]) => d));
}

/** `YYYY-MM-DD` of a Date in the local time zone. */
export function localDayKey(d: Date): DateOnly {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parses `YYYY-MM-DD` as local midnight. */
export function parseDay(day: DateOnly): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

export function addDaysKey(day: DateOnly, n: number): DateOnly {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return localDayKey(d);
}

/** Whole days from `a` to `b` (b - a). */
export function diffDays(a: DateOnly, b: DateOnly): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(day: DateOnly): number {
  return parseDay(day).getDay();
}

export function daysBetween(from: DateOnly, to: DateOnly): DateOnly[] {
  const out: DateOnly[] = [];
  for (let d = from; d <= to; d = addDaysKey(d, 1)) out.push(d);
  return out;
}
