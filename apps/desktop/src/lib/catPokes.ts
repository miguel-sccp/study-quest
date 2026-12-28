import { t, tk } from './i18n';

/**
 * O Otto quando alguém clica nele (ideia do Miguel, 28/12): nem todo clique vira fala. Ele alterna um gesto
 * (abre o olho, mexe o rabo, dá um tapinha no mouse ou no dedo) com uma fala de quem levou uma cutucada, vai
 * perdendo a paciência, avisa, e no clique seguinte se esconde: fica só o rabo, depois só os olhos vigiando,
 * e ele volta num susto. As falas gerais (catPhrases.ts) continuam, mas fora do clique.
 */
export type PokeGesture = 'olho' | 'rabo' | 'tapa';
export type PokeTalk = 'leve' | 'bravo' | 'aviso';
export type PokeMove = PokeGesture | PokeTalk | 'esconde' | 'vigia' | 'susto' | 'volta';

/** Quanto dura cada movimento, em milissegundos (os desenhos estão em styles.css). */
export const POKE_MS: Record<PokeMove, number> = {
  olho: 1300, rabo: 1000, tapa: 800, leve: 600, bravo: 800, aviso: 1000,
  esconde: 1800, vigia: 1200, // juntos, os 3 segundos escondido
  susto: 1000, volta: 400,
};
/** Sem clique por esse tempo, ele se acalma e a história começa de novo. */
export const POKE_CALM_MS = 12_000;
/** Cliques mais rápidos que isso contam como um só. */
export const POKE_GAP_MS = 350;

export const POKE_LINES: Record<PokeTalk | 'susto', string[]> = {
  leve: [tk('Por que você tá clicando em mim?'), tk('Ei! Quem me cutucou?'), tk('Eu tava dormindo.'), tk('Eu não sou um botão.')],
  bravo: [tk('Para de clicar em mim.'), tk('Isso aí é a minha barriga.'), tk('De novo? Vai estudar.')],
  aviso: [tk('Você vai se arrepender se clicar mais uma vez.')],
  susto: [tk('Eu avisei.')],
};

const STORY = ['gesto', 'leve', 'gesto', 'bravo', 'gesto', 'aviso', 'esconde'] as const;
export interface PokeReaction { move: PokeMove; line?: string }

/** A história dos cliques. `calm` (reduzir movimento) pula os gestos: cada clique já traz uma fala. */
export function createPokes(rand: () => number = Math.random) {
  let step = 0;
  let lastAt = -Infinity;
  let gestures: PokeGesture[] = [];
  let hides = 0;
  const turn = { leve: 0, bravo: 0, aviso: 0, susto: 0 };
  const line = (k: keyof typeof turn) => t(POKE_LINES[k][turn[k]++ % POKE_LINES[k].length]!);
  const shuffled = () => {
    const a: PokeGesture[] = ['olho', 'rabo', 'tapa'];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(rand() * (i + 1)));
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
  };
  return {
    poke(now: number, calm = false): PokeReaction | null {
      if (now - lastAt < POKE_GAP_MS) return null;
      if (now - lastAt > POKE_CALM_MS) step = 0;
      lastAt = now;
      if (calm && STORY[step] === 'gesto') step++;
      const now_ = STORY[step]!;
      step = (step + 1) % STORY.length;
      if (now_ === 'gesto') {
        if (!gestures.length) gestures = shuffled();
        return { move: gestures.pop()! };
      }
      return now_ === 'esconde' ? { move: 'esconde' } : { move: now_, line: line(now_) };
    },
    /** Como ele sai do esconderijo: quase sempre no susto; uma vez em cada três, só vigia e volta quieto. */
    comeBack(calm = false): PokeReaction {
      const quiet = calm || ++hides % 3 === 0;
      return quiet ? { move: 'volta' } : { move: 'susto', line: line('susto') };
    },
  };
}
