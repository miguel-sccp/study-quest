import { useSyncExternalStore } from 'react';

/** Appearance chosen by the student. "system" follows the operating system (light/dark). */
export type ThemeChoice = 'light' | 'dark' | 'system';

const KEY = 'sq-theme';
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
const listeners = new Set<() => void>();

export function getThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    /* storage unavailable */
  }
  return 'light';
}

export function resolvedTheme(choice: ThemeChoice = getThemeChoice()): 'light' | 'dark' {
  if (choice === 'system') return media?.matches ? 'dark' : 'light';
  return choice;
}

/** Writes data-theme on <html>; the palettes live in styles.css. */
export function applyTheme() {
  document.documentElement.dataset.theme = resolvedTheme();
  listeners.forEach((l) => l());
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* storage unavailable */
  }
  applyTheme();
}

media?.addEventListener('change', () => getThemeChoice() === 'system' && applyTheme());

export function useTheme() {
  const choice = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getThemeChoice,
  );
  return { choice, resolved: resolvedTheme(choice), setChoice: setThemeChoice };
}
