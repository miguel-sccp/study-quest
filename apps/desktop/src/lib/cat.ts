/** Cores do gatinho do Study Quest conforme a ofensiva e o tema. */

export const FIRE_CAT_DAYS = 30;

/** 0 = apagado; entre 0 e 1 = quão laranja; 1 = gato de fogo. */
export function catLevel(streak: number): number {
  if (!Number.isFinite(streak) || streak <= 0) return 0;
  return Math.min(1, Math.max(0.12, streak / FIRE_CAT_DAYS));
}

function mix(a: string, b: string, t: number) {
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
