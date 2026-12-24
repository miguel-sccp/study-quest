/**
 * Tema de Natal: gorrinho e cachecol no gatinho e neve caindo no app inteiro.
 * 'auto' liga sozinho de 1º de dezembro até 6 de janeiro (Dia de Reis); 'on' deixa sempre ligado; 'off' desliga.
 * Para desligar antes da hora, troque para 'off' e gere uma versão nova.
 */
export const CHRISTMAS_THEME: 'auto' | 'on' | 'off' = 'auto';

export function isChristmasSeason(date: Date = new Date(), mode: 'auto' | 'on' | 'off' = CHRISTMAS_THEME): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  const month = date.getMonth(); // 0 = janeiro, 11 = dezembro
  return month === 11 || (month === 0 && date.getDate() <= 6);
}
