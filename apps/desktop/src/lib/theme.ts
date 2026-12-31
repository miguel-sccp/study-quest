import { useSyncExternalStore } from 'react';
import { isPremiumNow, onPremiumChange } from './premium';
import { tk } from './i18n';
import { paintTopBar } from './topBar';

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

/** Cor de destaque (recurso do Premium). "verde" é a cor da marca e vale para todos. */
export type Accent = 'verde' | 'azul' | 'roxo' | 'laranja' | 'rosa';
export const ACCENTS: { id: Accent; label: string; swatch: string }[] = [
  { id: 'verde', label: tk('Verde'), swatch: '#1fa463' },
  { id: 'azul', label: tk('Azul'), swatch: '#2f80ed' },
  { id: 'roxo', label: tk('Roxo'), swatch: '#7c5ce6' },
  { id: 'laranja', label: tk('Laranja'), swatch: '#e8791c' },
  { id: 'rosa', label: tk('Rosa'), swatch: '#e0457f' },
];
const ACCENT_KEY = 'sq-accent';
export function getAccent(): Accent {
  try {
    const v = localStorage.getItem(ACCENT_KEY);
    if (ACCENTS.some((a) => a.id === v)) return v as Accent;
  } catch {
    /* storage unavailable */
  }
  return 'verde';
}
export function setAccent(a: Accent) {
  try {
    localStorage.setItem(ACCENT_KEY, a);
  } catch {
    /* storage unavailable */
  }
  applyTheme();
}

/** Writes data-theme (and data-accent, on Premium) on <html>; the palettes live in styles.css. */
export function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = resolvedTheme();
  const accent = isPremiumNow() ? getAccent() : 'verde';
  if (accent === 'verde') delete root.dataset.accent;
  else root.dataset.accent = accent;
  paintTopBar();
  listeners.forEach((l) => l());
}
onPremiumChange(applyTheme);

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
  const accent = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getAccent,
  );
  return { choice, resolved: resolvedTheme(choice), setChoice: setThemeChoice, accent, setAccent };
}
