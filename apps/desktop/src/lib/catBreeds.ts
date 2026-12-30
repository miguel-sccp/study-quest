import { tk } from './i18n';
/**
 * Raças do gatinho (Premium). O gato dorme enrolado e, quando o app abre, acorda com as cores da raça.
 * Sem Premium fica o gato padrão: preto (tema escuro) ou branco (tema claro), que acorda laranja.
 * A escolha fica só neste aparelho; se o Premium acabar, volta para o padrão sem apagar a escolha.
 */
export type CatBreedId = 'padrao' | 'laranja' | 'siames' | 'persa' | 'frajola' | 'tricolor' | 'azul' | 'preto' | 'branco';

export interface CatBreed {
  id: CatBreedId;
  label: string;
  premium: boolean;
  fur: string;
  eye: string;
  /** Listras (gato tigrado). */
  stripe?: string;
  /** Pontas escuras (siamês): máscara, orelhas, patas e rabo. */
  points?: string;
  /** Partes brancas (frajola): peito, focinho e patas. */
  white?: string;
  /** Manchas (tricolor). */
  patches?: [string, string];
  /** Pelo fofo nas bochechas (persa). */
  fluffy?: boolean;
}

export const CAT_BREEDS: CatBreed[] = [
  { id: 'padrao', label: tk('Gatinho do Study Quest'), premium: false, fur: '#FF7A1A', stripe: '#D9540A', eye: '#9BE15D' },
  { id: 'laranja', label: tk('Laranja tigrado'), premium: true, fur: '#FF8A2A', stripe: '#D9540A', eye: '#9BE15D' },
  { id: 'siames', label: tk('Siamês'), premium: true, fur: '#F3E3C8', points: '#5B4636', eye: '#6EC6FF' },
  { id: 'persa', label: tk('Persa'), premium: true, fur: '#C9C3DA', eye: '#F5B83D', fluffy: true },
  { id: 'frajola', label: tk('Frajola'), premium: true, fur: '#2E2D3A', white: '#FBFAF7', eye: '#F5D547' },
  { id: 'tricolor', label: tk('Tricolor'), premium: true, fur: '#FBFAF7', patches: ['#F28C28', '#2E2D3A'], eye: '#9BE15D' },
  { id: 'azul', label: tk('Azul-russo'), premium: true, fur: '#8A93A6', eye: '#7BD88F' },
  { id: 'preto', label: tk('Preto'), premium: true, fur: '#2E2D3A', eye: '#F5D547' },
  { id: 'branco', label: tk('Branco'), premium: true, fur: '#FBFAF7', eye: '#6EC6FF' },
];

/** Cor do gato padrão enquanto dorme: preto no tema escuro, branco no claro. */
export function sleepyDefaultFur(theme: 'light' | 'dark') {
  return theme === 'dark' ? '#2E2D3A' : '#F4F1EC';
}

/** Raça que aparece: a escolhida, se for do Premium e a pessoa for Premium; senão, a padrão. */
export function breedFor(id: string | null | undefined, premium: boolean): CatBreed {
  const b = CAT_BREEDS.find((x) => x.id === id);
  if (!b || (b.premium && !premium)) return CAT_BREEDS[0]!;
  return b;
}

const KEY = 'sq-gato-raca';
const listeners = new Set<() => void>();
export function storedBreed(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
export function setStoredBreed(id: CatBreedId) {
  try { localStorage.setItem(KEY, id); } catch { /* sem armazenamento */ }
  listeners.forEach((l) => l());
}
export function onBreedChange(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }
