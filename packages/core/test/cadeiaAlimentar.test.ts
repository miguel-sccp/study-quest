import { describe, expect, it } from 'vitest';
import { animalSlip, buildQuestion, factsFor, isReliableQuestion, withoutTrophicSlip, type Question } from '../src';

type Raw = Record<string, unknown>;
const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };
const mc = (prompt: string, options: string[], correct: number, explanation = ''): Raw => ({ type: 'multiple_choice', prompt, options, correct: [correct], explanation });
const tf = (prompt: string, answer: boolean, explanation = ''): Raw => ({ type: 'true_false', prompt, answer, explanation });
const TYPICAL = 'Qual dos animais abaixo é um exemplo típico de consumidor secundário?';

/** A primeira saiu do app em 28/12/2026, na lição "Níveis tróficos". */
const ERRADAS: Raw[] = [
  mc(TYPICAL, ['Águia', 'Rato', 'Minhoca', 'Coelho'], 1, 'Ratos comem herbívoros e são consumidores secundários.'),
  mc(TYPICAL, ['Águia', 'Rato', 'Minhoca', 'Coelho'], 1),
  mc('Qual destes é um consumidor primário?', ['Cobra', 'Capim', 'Fungo'], 0, 'A cobra come outros animais.'),
  mc('Qual organismo ocupa o segundo nível trófico?', ['Leão', 'Coelho', 'Capim'], 0),
  mc('Quem é o produtor da cadeia alimentar?', ['Gafanhoto', 'Capim', 'Sapo'], 0),
  mc('Qual é o nível trófico do coelho?', ['Produtor', 'Consumidor primário', 'Consumidor secundário'], 2),
  mc('Qual é um exemplo de consumidor primário?', ['Coelho', 'Gafanhoto', 'Cobra'], 0, 'Come plantas.'),
  mc('Quem come o capim?', ['O boi', 'A onça', 'O fungo'], 0, 'O boi é consumidor secundário.'),
  tf('O coelho é um consumidor secundário.', true, 'Ele come cenoura.'),
  tf('Os produtores, como os fungos, fazem fotossíntese.', true),
  tf('A águia, que come cobras, é consumidor primário.', true),
  { type: 'matching', prompt: 'Associe cada ser vivo ao seu nível.', pairs: [['Capim', 'Produtor'], ['Coelho', 'Consumidor secundário'], ['Cobra', 'Consumidor primário']], explanation: '' },
  { type: 'fill_blank', prompt: 'Complete.', template: 'O gafanhoto é um consumidor {{0}}.', blanks: [['secundário']], explanation: '' },
  { type: 'short_answer', prompt: 'Cite um exemplo de consumidor secundário.', accepted: ['coelho'], explanation: '' },
];

const CERTAS: Raw[] = [
  mc(TYPICAL, ['Sapo', 'Rato', 'Coelho'], 0, 'O sapo come insetos herbívoros.'),
  mc('Na cadeia milho → gafanhoto → rato → cobra, quem é o consumidor secundário?', ['Rato', 'Gafanhoto', 'Cobra'], 0, 'O rato come o gafanhoto, que é o consumidor primário.'),
  mc('Na cadeia capim → coelho → cobra, quem é o consumidor secundário?', ['Cobra', 'Coelho', 'Capim'], 0, 'O coelho é consumidor primário, e a cobra, que come o coelho, é consumidor secundário.'),
  mc('Qual animal come o consumidor primário na cadeia capim, coelho e raposa?', ['Raposa', 'Coelho'], 0),
  mc('Quem serve de alimento para o consumidor secundário?', ['Coelho', 'Águia'], 0),
  mc('Quem come o coelho ocupa qual nível trófico?', ['Consumidor secundário', 'Consumidor primário'], 0),
  { ...mc('No esquema, quem é o consumidor secundário?', ['Rato', 'Gafanhoto', 'Cobra'], 0, 'O rato é o consumidor secundário.'), figure: { kind: 'chain', items: ['Milho', 'Gafanhoto', 'Rato', 'Cobra'], hide: null } },
  mc('Na savana, qual animal é um consumidor primário?', ['Zebra', 'Leão', 'Hiena'], 0),
  mc('Qual destes é um consumidor primário?', ['Coelho', 'Cobra', 'Capim'], 0, 'Produtor: capim, consumidor primário: coelho, consumidor secundário: cobra.'),
  mc('Qual destes NÃO é um consumidor secundário?', ['Coelho', 'Cobra', 'Sapo'], 0),
  mc('Qual é o nível trófico do coelho?', ['Consumidor primário', 'Consumidor secundário'], 0, 'Produtor (capim), consumidor primário (coelho), consumidor secundário (cobra).'),
  tf('O coelho é um consumidor secundário.', false, 'O coelho come plantas.'),
  { type: 'matching', prompt: 'Associe.', pairs: [['Capim', 'Produtor'], ['Gafanhoto', 'Consumidor primário'], ['Rato', 'Consumidor secundário'], ['Cobra', 'Consumidor terciário']], explanation: '' },
  { type: 'fill_blank', prompt: 'Complete.', template: 'O gafanhoto é um consumidor {{0}}.', blanks: [['primário']], explanation: '' },
  { type: 'short_answer', prompt: 'Cite um exemplo de consumidor secundário.', accepted: ['cobra'], explanation: '' },
];

describe('animal no nível errado da cadeia alimentar', () => {
  it.each(ERRADAS.map((q, i) => [i, q['prompt'], q] as const))('barra %i: %s', (_, __, q) => {
    expect(() => buildQuestion(q, base)).toThrow();
  });
  it.each(CERTAS.map((q, i) => [i, q['prompt'], q] as const))('aceita %i: %s', (_, __, q) => {
    expect(() => buildQuestion(q, base)).not.toThrow();
  });
  it('não acusa quando o assunto da frase é outro', () => {
    for (const s of [
      'Quem come o coelho é consumidor secundário.', 'O predador do coelho é um consumidor secundário.',
      'Cobras que comem coelhos que são consumidores primários ajudam no controle.',
      'Consumidor primário é todo herbívoro que se alimenta dos produtores, como coelhos ou gafanhotos.',
      'Consumidores secundários comem herbívoros, como cobras que comem ratos.',
      'Sem o coelho, o consumidor secundário fica sem alimento.', 'O consumidor primário é comido pela cobra.',
      'O gavião é consumidor terciário quando come a cobra, e secundário quando come o coelho.',
      'Capim (produtor), gafanhoto (consumidor primário), rato (consumidor secundário).',
      'O coelho não é consumidor secundário.', 'O coelho é consumidor secundário?',
    ]) expect(animalSlip(s), s).toBeNull();
  });
  it('a questão guardada sai do treino, a do professor fica, e a frase errada sai da lição', () => {
    const q = { id: 'q', ...base, type: 'multiple_choice', difficulty: 2, prompt: TYPICAL, explanation: '', hints: [], variantGroup: null, origin: 'ai', validated: true, options: [{ id: 'a', text: 'Rato' }, { id: 'b', text: 'Coelho' }], correctOptionIds: ['a'] } as Question;
    expect(isReliableQuestion(q)).toBe(false);
    expect(isReliableQuestion({ ...q, origin: 'manual' })).toBe(true);
    expect(withoutTrophicSlip('O capim alimenta o boi. O boi é um consumidor secundário. A onça come o boi.')).toBe('O capim alimenta o boi. A onça come o boi.');
  });
  it('o pedido já leva os exemplos certos', () => {
    expect(factsFor('Cadeia alimentar', 'Níveis tróficos').join(' ')).toContain('rato são exemplos de consumidor primário');
  });
});
