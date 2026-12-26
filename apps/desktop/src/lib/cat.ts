/** Cores do gatinho do Study Quest conforme a ofensiva e o tema. */
import type { CatBreed } from './catBreeds';

export const FIRE_CAT_DAYS = 30;

/** 0 = apagado; entre 0 e 1 = quão laranja; 1 = gato de fogo. */
export function catLevel(streak: number): number {
  if (!Number.isFinite(streak) || streak <= 0) return 0;
  return Math.min(1, Math.max(0.12, streak / FIRE_CAT_DAYS));
}

export function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((x, i) => Math.round(x + (pb[i]! - x) * t).toString(16).padStart(2, '0')).join('');
}

/** Cor do pelo: base do tema quando apagado; de laranja claro a laranja forte quando aceso. */
export function catColors(level: number, theme: 'light' | 'dark') {
  if (level <= 0) {
    return theme === 'dark'
      ? { fur: '#17181c', line: '#8b8f99', belly: '#26282e', inner: '#3a3d45' }
      : { fur: '#fbfbfa', line: '#4a4d55', belly: '#eceae6', inner: '#f2c6c6' };
  }
  const fur = mix('#f7b267', '#e8590c', level);
  return { fur, line: mix('#b5651d', '#8a2c02', level), belly: mix('#fde2c0', '#f7a046', level), inner: mix('#f9c9a8', '#ff8a5c', level) };
}

/** Brilho de uma cor #rrggbb, de 0 (preto) a 1 (branco). */
export function lightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/**
 * Cores do gatinho do Início com a raça escolhida (raça padrão = laranja da ofensiva, `null` aqui).
 * O traço é escuro, mas clareia em gato escuro no tema escuro para não sumir no fundo.
 */
export function breedCatColors(breed: CatBreed, theme: 'light' | 'dark') {
  if (breed.id === 'padrao') return null;
  const dark = lightness(breed.fur) < 0.3;
  const line = dark ? (theme === 'dark' ? '#8b8f99' : '#1d1c26') : mix(breed.fur, '#1d1c26', 0.6);
  return {
    fur: breed.fur,
    line,
    belly: breed.white ?? mix(breed.fur, '#ffffff', dark ? 0.15 : 0.4),
    inner: breed.points ?? (dark ? '#4a4858' : '#f2c6c6'),
    eye: breed.eye,
    points: breed.points,
    stripe: breed.stripe,
    patches: breed.patches,
    white: breed.white,
    fluffy: !!breed.fluffy,
  };
}

/**
 * Gracinhas do gatinho quando o aluno toca nele no Início (uma sorteada por toque), em milissegundos.
 * Os movimentos ficam em styles.css (sq-trick-*).
 */
export const CAT_TRICKS = {
  peek: 1500, // abre um olho, olha pro aluno e volta a dormir
  stretch: 1500, // acorda, se espreguiça e boceja
  jump: 900, // pulinho assustado e cai sentado
  purr: 1500, // ronrona, com ondinhas saindo dele
  lick: 1700, // lambe a patinha e passa na orelha
  whip: 900, // chicotinho com o rabo
} as const;
/** Duração de cada gracinha, incluindo o cochilo, que ele só faz sozinho. */
export const CAT_TRICK_MS = { ...CAT_TRICKS, nap: 4200 } as const;
export type CatTrick = keyof typeof CAT_TRICK_MS;
/** O que ele faz sozinho de vez em quando no Início (o pulinho assustado fica só para o toque). */
export const CAT_IDLE_TRICKS: CatTrick[] = ['nap', 'nap', 'peek', 'stretch', 'purr', 'lick', 'whip'];
export const randomCatTrick = (rand = Math.random): CatTrick => pick(Object.keys(CAT_TRICKS) as CatTrick[], rand);
export const randomIdleTrick = (rand = Math.random): CatTrick => pick(CAT_IDLE_TRICKS, rand);
function pick<T>(all: T[], rand: () => number): T {
  return all[Math.min(all.length - 1, Math.floor(rand() * all.length))]!;
}
