/**
 * Questões para medir as regras. As marcadas com `real` saíram do app em 27/12/2026 (lições "Cadeia
 * alimentar" e "PA"); as outras repetem o mesmo tipo de erro com outras palavras e outras matérias.
 */
type Raw = Record<string, unknown>;
const mc = (prompt: string, options: string[], correct: number, explanation = '', more: Raw = {}): Raw => ({ type: 'multiple_choice', prompt, options, correct: [correct], explanation, ...more });
const num = (prompt: string, answer: number, solution: string, more: Raw = {}): Raw => ({ type: 'numeric', prompt, answer, solution, explanation: '', ...more });
const tf = (prompt: string, answer: boolean, explanation = ''): Raw => ({ type: 'true_false', prompt, answer, explanation });

export const ERRADAS: { real?: true; q: Raw }[] = [
  { real: true, q: num('Se a energia solar captada pelos produtores é 1500 kcal, quantas kcal chegam ao terceiro nível trófico (consumidores terciários) usando a regra dos 10 %?', 1.5, '$E_3 = 1500 \\times (0.10)^3 = 1.5$ kcal') },
  { real: true, q: mc('Qual das seguintes sequências é uma PA?', ['3, 7, 11, 15', '5, 5, 5, 5', '2, 4, 7, 11'], 0) },
  { q: num('Os produtores têm 20 000 kcal. Pela regra dos 10%, quanta energia chega aos consumidores secundários?', 20, '$20000 \\times 0{,}1^3 = 20$ kcal') },
  { q: num('Os produtores de um lago fixam 8.000 kcal. Quantas kcal chegam ao 3º nível trófico pela regra dos 10%?', 8, '$8000 \\cdot 0{,}001 = 8$') },
  { q: mc('Se os consumidores primários têm 500 kcal, quanto chega aos consumidores terciários (regra dos 10%)?', ['50 kcal', '5 kcal', '0,5 kcal'], 0, 'Passam 10% a cada nível.') },
  { q: mc('Quem são os animais do segundo nível trófico (consumidores secundários)?', ['Os que comem herbívoros', 'Os que fazem fotossíntese', 'Os fungos'], 0) },
  { q: tf('Os consumidores primários ocupam o primeiro nível trófico.', true, 'Eles comem os produtores.') },
  { q: mc('Quem come os herbívoros?', ['Consumidores secundários', 'Produtores', 'Decompositores'], 0, 'Os consumidores secundários ocupam o segundo nível trófico.') },
  { q: num('Um carro anda 150 km em 2 horas. Qual a velocidade média?', 85, '$v = 150 / 2 = 75$ km/h', { unit: 'km/h' }) },
  { q: num('Qual é o 10º termo da PA (3, 7, 11, ...)?', 43, '$a_{10} = 3 + 9 \\cdot 4 = 39$') },
  { q: num('Quanto é 15% de 240?', 24, '$240 \\times 0{,}15 = 36$') },
  { q: num('Um retângulo tem lados 6 cm e 9 cm. Qual a área?', 30, 'A área é $6 \\times 9 = 54$ cm².') },
  { q: tf('A água pura ferve a 100 °C ao nível do mar.', false, 'Verdadeiro: ao nível do mar a água ferve a 100 °C.') },
  { q: tf('O DNA fica só fora da célula.', true, 'Falso, porque o DNA das células eucarióticas fica no núcleo.') },
  { q: tf('A Lei Áurea é de 1889.', true, 'A afirmação é falsa: ela é de 1888.') },
  { q: mc('O que a fotossíntese produz?', ['Glicose', 'Gás oxigênio', 'Todas as alternativas anteriores'], 2) },
  { q: mc('Quais são gases do ar?', ['Nitrogênio', 'Oxigênio', 'Ferro', 'A e B'], 3) },
  { q: mc('Qual sequência é uma PG?', ['2, 4, 8, 16', '7, 7, 7, 7', '1, 2, 4, 7'], 0) },
  { q: mc('Qual é a capital do Brasil?', ['Rio de Janeiro', 'Brasília', 'Salvador'], 1, '', { optionFeedback: ['Foi até 1960.', 'Incorreto: a capital mudou em 1960.', 'Foi até 1763.'] }) },
  { q: mc('Qual opção vale $2(x+3)$?', ['2x + 6', '2x + 3', '6 + 2x'], 0) },
];

/** Certas, algumas de propósito parecidas com as erradas: não podem ser barradas. */
export const CERTAS: Raw[] = [
  num('Se os produtores captam 1500 kcal, quantas kcal chegam ao terceiro nível trófico (consumidores secundários) pela regra dos 10%?', 15, '$1500 \\times 0{,}1^2 = 15$ kcal'),
  num('Os produtores têm 10 000 kcal. Quantas kcal chegam aos consumidores terciários pela regra dos 10%?', 10, '$10000 \\times 0{,}001 = 10$'),
  num('Quanta energia chega aos consumidores primários se os produtores têm 5.000 kcal (regra dos 10%)?', 500, '10% de 5.000 = 500 kcal'),
  num('Os consumidores secundários receberam 30 kcal. Pela regra dos 10%, quantas kcal havia nos produtores?', 3000, '$30 \\times 100 = 3000$'),
  num('Os produtores têm 2000 kcal. Pela regra dos 10%, quantas kcal se perdem até os consumidores primários?', 1800, '$2000 - 200 = 1800$'),
  mc('Quem ocupa o segundo nível trófico?', ['Consumidores primários', 'Consumidores secundários', 'Produtores'], 0, 'Os produtores são o primeiro nível trófico, e os consumidores primários são o segundo nível trófico.'),
  mc('Numa cadeia capim, gafanhoto, sapo e cobra, qual é o nível da cobra?', ['2º nível trófico', '3º nível trófico', '4º nível trófico'], 2, 'O capim é produtor (1º nível), o gafanhoto é consumidor primário (2º nível), o sapo é consumidor secundário (3º nível) e a cobra é consumidor terciário (4º nível).'),
  tf('A energia passa do primeiro nível trófico para os consumidores primários.', true, 'Os consumidores primários comem os produtores.'),
  tf('Os consumidores primários ocupam o primeiro nível trófico.', false, 'O primeiro nível trófico é dos produtores.'),
  mc('Qual das sequências é uma PA?', ['3, 7, 11, 15', '2, 4, 8, 16', '2, 4, 7, 11'], 0, 'A diferença é sempre 4.'),
  num('Um carro anda 150 km em 2 horas. Qual a velocidade média?', 75, '$v = \\frac{150}{2} = 75$ km/h', { unit: 'km/h' }),
  num('Quanto é 1/4 em decimal?', 0.25, '$1 \\div 4 = 0{,}25$'),
  num('Qual a área de um círculo de raio 5 cm? Use π = 3,14.', 78.5, '$A = \\pi r^2 = 3{,}14 \\times 25 = 78{,}5$ cm²'),
  num('Um lucro de R$ 30 sobre R$ 120 é quantos por cento?', 25, '$30/120 = 0{,}25$, ou seja, 25%'),
  num('Quantos segundos tem 1,5 hora?', 5400, '$1{,}5 \\times 3600 = 5.400$ s'),
  num('A luz anda 3·10⁸ m/s. Quantos metros em 2 s?', 600000000, '$d = 3 \\times 10^8 \\cdot 2 = 6 \\times 10^8$ m'),
  num('Resolva x² = 49 (raiz positiva).', 7, '$x = \\sqrt{49} = 7$'),
  num('Um sapo pula 40 cm. Quantos metros são 5 pulos?', 2, '$5 \\times 40 = 200$ cm'),
  num('Qual a temperatura final, se estava 3 °C e caiu 8 °C?', -5, '$3 - 8 = -5$'),
  tf('A água pura ferve a 100 °C ao nível do mar.', true, 'Verdadeiro: a pressão é de 1 atm.'),
  tf('A Lei Áurea é de 1889.', false, 'Ela foi assinada em 13 de maio de 1888.'),
  tf('O som se propaga no vácuo.', false, 'Falso, porque o som precisa de um meio material.'),
  mc('Qual é a capital do Brasil?', ['Rio de Janeiro', 'Brasília', 'Salvador'], 1, 'Brasília é a capital desde 1960.', { optionFeedback: ['Incorreto: foi até 1960.', 'Correto: desde 1960.', 'Errado: foi até 1763.'] }),
  mc('Qual vitamina o corpo produz com a luz do sol?', ['Vitamina D', 'Vitamina C', 'Todas as anteriores'], 0),
  mc('Qual opção vale $2(x+3)$?', ['2x + 6', '2x + 3', 'x + 6'], 0, 'Multiplique os dois termos por 2.'),
  mc('Quem escreveu Dom Casmurro?', ['Machado de Assis', 'José de Alencar', 'Lima Barreto'], 0, 'O romance é de 1899.'),
  { type: 'fill_blank', prompt: 'Complete.', template: 'Os herbívoros são consumidores {{0}}.', blanks: [['primários', 'primarios']], explanation: 'Eles ficam no 2º nível trófico.' },
  { type: 'find_error', prompt: 'Ache o passo errado.', steps: ['Produtores são o 1º nível trófico.', 'Consumidores primários são o 3º nível trófico.', 'Fungos são decompositores.'], wrongStep: 1, correction: 'Consumidores primários são o 2º nível.' },
  { type: 'matching', prompt: 'Associe.', pairs: [['Capim', 'Produtor'], ['Gafanhoto', 'Consumidor primário'], ['Sapo', 'Consumidor secundário']], explanation: '' },
  { type: 'essay', prompt: 'Explique por que há poucos predadores no topo da cadeia.', modelAnswer: 'A energia diminui a cada nível.', rubric: ['Cita a perda de energia'], explanation: '' },
];
