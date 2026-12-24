import { useSyncExternalStore } from 'react';

/**
 * Idiomas da interface. O texto em português do código é a própria chave de tradução
 * (estilo gettext): `t('Configurações')` procura a frase no dicionário do idioma escolhido
 * e, se não achar, mostra o português. Assim, frase nova sem tradução nunca quebra a tela.
 *
 * Os dicionários ficam em `src/locales/<idioma>.json` (português → tradução) e são carregados
 * sob demanda, antes da primeira tela. O conteúdo de estudo (lições, banco de questões, ENEM,
 * redação) não passa por aqui: ele é feito para o Brasil e continua em português.
 */
export type Lang = 'pt' | 'en' | 'es';

export const LANGS: { id: Lang; label: string; locale: string }[] = [
  { id: 'pt', label: 'Português', locale: 'pt-BR' },
  { id: 'en', label: 'English', locale: 'en-US' },
  { id: 'es', label: 'Español', locale: 'es-ES' },
];

const KEY = 'sq-lang';
type Dict = Record<string, string>;
const loaders = import.meta.glob<{ default: Dict }>('../locales/*.json');
const listeners = new Set<() => void>();

let current: Lang = 'pt';
let dict: Dict = {};

const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.id === v);

/** Idioma do sistema (navegador ou celular), se for um dos que o app tem. */
export function systemLang(langs: readonly string[] = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])): Lang | null {
  for (const tag of langs) {
    const base = (tag || '').toLowerCase().split(/[-_]/)[0];
    if (isLang(base)) return base;
  }
  return null;
}

/** O que o aluno escolheu em Configurações: um idioma ou "system" (seguir o sistema). */
export function getLangChoice(): Lang | 'system' {
  try {
    const v = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    if (isLang(v)) return v;
  } catch {
    /* storage unavailable */
  }
  return 'system';
}

/** Idioma em uso: o escolhido; senão, o do sistema; senão, português. */
export function resolveLang(choice: Lang | 'system' = getLangChoice()): Lang {
  return choice === 'system' ? (systemLang() ?? 'pt') : choice;
}

export const getLang = () => current;
/** Locale BCP 47 do idioma atual, para datas e números (Intl / toLocaleString). */
export const locale = (lang: Lang = current) => LANGS.find((l) => l.id === lang)!.locale;

async function loadDict(lang: Lang): Promise<Dict> {
  if (lang === 'pt') return {};
  const load = loaders[`../locales/${lang}.json`];
  if (!load) return {};
  try {
    return (await load()).default;
  } catch {
    return {};
  }
}

/** Carrega o idioma escolhido (chamar antes de desenhar a primeira tela). */
export async function initLang() {
  await applyLang(resolveLang());
}

async function applyLang(lang: Lang) {
  const next = await loadDict(lang);
  current = lang;
  dict = next;
  if (typeof document !== 'undefined') document.documentElement.lang = locale(lang);
  listeners.forEach((l) => l());
}

/** Troca o idioma (Configurações). "system" volta a seguir o idioma do sistema. */
export async function setLangChoice(choice: Lang | 'system') {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* storage unavailable */
  }
  await applyLang(resolveLang(choice));
}

/** Só para testes: usa um dicionário pronto sem carregar arquivo. */
export function setDictForTests(lang: Lang, d: Dict) {
  current = lang;
  dict = d;
}

/**
 * Traduz uma frase da interface. `vars` preenche `{nome}` na frase:
 * `t('Olá, {nome}!', { nome })`. Sem tradução, devolve o português.
 */
export function t(text: string, vars?: Record<string, string | number>): string {
  let s = (current !== 'pt' && dict[text]) || text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
  return s;
}

/**
 * Marca uma frase para tradução sem traduzir agora (listas fora de componentes, como menus).
 * Na tela, use `t(item.label)`. Serve para o extrator achar a frase.
 */
export const tk = (text: string) => text;

/** Plural simples: `tn(n, '{n} questão', '{n} questões')`. */
export function tn(n: number, one: string, many: string, vars?: Record<string, string | number>): string {
  return t(n === 1 ? one : many, { n: fmtNum(n), ...vars });
}

/** Número no formato do idioma (1.234,5 / 1,234.5). */
export const fmtNum = (n: number, opts?: Intl.NumberFormatOptions) => n.toLocaleString(locale(), opts);

/** Data no formato do idioma. Aceita Date, ISO ou "AAAA-MM-DD" (lido ao meio-dia, sem pular de dia). */
export function fmtDate(d: Date | string | number, opts?: Intl.DateTimeFormatOptions): string {
  const date = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d);
  return date.toLocaleDateString(locale(), opts);
}
export const fmtDateTime = (d: Date | string | number, opts?: Intl.DateTimeFormatOptions) => new Date(d).toLocaleString(locale(), opts);
export const fmtTime = (d: Date | string | number, opts?: Intl.DateTimeFormatOptions) => new Date(d).toLocaleTimeString(locale(), opts);

/** Re-renderiza quando o idioma muda e devolve o idioma atual. */
export function useLang(): Lang {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => current,
  );
}

/** Nome do idioma para a IA ("português do Brasil", "English"...), usado nos pedidos de resposta. */
export function langNameForAi(lang: Lang = current): string {
  return { pt: 'português do Brasil', en: 'English', es: 'español' }[lang];
}
