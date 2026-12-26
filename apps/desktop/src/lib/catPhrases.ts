import { localDayKey } from '@sq/core';
import { getLang, t, tk } from './i18n';

/**
 * Falas do gatinho do Início (balãozinho). Uma vez por dia o app busca a lista do dia na função
 * "frases-gatinho" do servidor (a IA gera uma lista por idioma, para todo mundo; não gasta o limite de
 * IA do aluno e nada dele vai junto). Sem internet, sem servidor ou com resposta vazia, usa as frases fixas.
 */
export const FIXED_CAT_PHRASES = [
  tk('Miau! Bora estudar um pouquinho?'),
  tk('Cada lição deixa meu pelo mais quentinho.'),
  tk('Uma pausa pra água e a gente volta!'),
  tk('Errar faz parte. Até gato cai do sofá.'),
  tk('Ronrom... adoro quando você aprende algo novo.'),
  tk('Dez minutinhos hoje já valem muito!'),
  tk('Revisar é tipo afiar as unhas do cérebro.'),
  tk('Tô de olho na sua ofensiva!'),
  tk('Cochilei, mas acordei pra te ver estudar.'),
  tk('Você consegue. Eu acredito em você!'),
  tk('Estudar comigo é mais divertido, né?'),
  tk('Respira fundo e vamos pra próxima.'),
];

const KEY = 'sq-gato-frases';
const RETRY_MS = 60 * 60 * 1000;

interface Cached { day: string; lang: string; phrases: string[]; at: number }

function readCache(): Cached | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Cached | null;
    return v && Array.isArray(v.phrases) ? v : null;
  } catch {
    return null;
  }
}

/** Mesmo filtro do servidor: só frases curtas e simples. */
export function safePhrases(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((x): x is string => typeof x === 'string')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 6 && s.length <= 70 && !/https?:|www\.|[@#<>{}[\]\\]|\d{3,}/i.test(s));
}

let loading: Promise<void> | null = null;

/** Busca as frases do dia (no máximo uma vez por dia; se falhar, tenta de novo depois de 1 hora). */
export function loadCatPhrases(now = new Date()): Promise<void> {
  const day = localDayKey(now);
  const lang = getLang();
  const c = readCache();
  if (c && c.day === day && c.lang === lang && (c.phrases.length || now.getTime() - c.at < RETRY_MS)) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    let phrases: string[] = [];
    try {
      const { cloud, cloudConfigured } = await import('./cloud');
      if (cloudConfigured) {
        const { data } = await cloud().functions.invoke<{ phrases: string[] }>('frases-gatinho', { body: { lang } });
        phrases = safePhrases(data?.phrases);
      }
    } catch {
      /* sem internet ou servidor: ficam as fixas */
    }
    try { localStorage.setItem(KEY, JSON.stringify({ day, lang, phrases, at: now.getTime() } satisfies Cached)); } catch { /* sem armazenamento */ }
  })().finally(() => { loading = null; });
  return loading;
}

/** Uma fala sorteada: das frases do dia (quando há) ou das fixas, sem repetir a última. */
export function randomCatPhrase(last?: string, rand = Math.random, now = new Date()): string {
  const c = readCache();
  const today = c && c.day === localDayKey(now) && c.lang === getLang() ? c.phrases : [];
  const pool = today.length >= 5 ? today : FIXED_CAT_PHRASES.map((p) => t(p));
  const options = pool.length > 1 ? pool.filter((p) => p !== last) : pool;
  return options[Math.min(options.length - 1, Math.floor(rand() * options.length))] ?? t(FIXED_CAT_PHRASES[0]!);
}
