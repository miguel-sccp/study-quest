import { newId, nowIso, type EnemArea, type EnemQuestion, type Repo } from '@sq/core';
import { saveEnemMock, type EnemMockRecord } from './enem';

/**
 * Questões de provas reais (Enem/Inep, ITA e outros vestibulares), guardadas no app.
 *
 * Regras para entrar no banco (veja docs/QUESTOES-REAIS.md):
 * - enunciado e alternativas copiados do caderno oficial, sem mudar nada;
 * - resposta pelo gabarito oficial da instituição (questão anulada não entra);
 * - fica de fora questão com texto, imagem, gráfico, tabela ou mapa de terceiros
 *   (linhas "Disponível em", "Adaptado de", autor, jornal) e prova com restrição de uso.
 */
export interface QuestionSource {
  /** Ex.: 'Enem', 'ITA'. */
  exam: string;
  year: number;
  /** Ex.: '2º dia, caderno 7 (azul)'. */
  booklet?: string;
  number: number;
  /** Página oficial da prova (não o PDF). */
  url: string;
}
export type RealQuestion = EnemQuestion & { source: QuestionSource };

const ENEM_2023_URL = 'https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos/2023';
const enem23 = (number: number, area: EnemArea, topic: string, text: string, options: string[], letter: 'A' | 'B' | 'C' | 'D' | 'E'): RealQuestion => ({
  area, topic, text, options, correct: 'ABCDE'.indexOf(letter), explanation: '',
  source: { exam: 'Enem', year: 2023, booklet: '2º dia, caderno 7 (azul)', number, url: ENEM_2023_URL },
});

/**
 * Banco de questões reais. Enem 2023, 2º dia, caderno 7 (azul): texto copiado do caderno oficial do Inep
 * (baixado em 20/12/2026), letra pelo gabarito oficial do mesmo caderno, e as de exatas resolvidas para conferir.
 * Só entram questões sem figura, gráfico, tabela e sem texto de terceiros.
 */
export const REAL_QUESTIONS: RealQuestion[] = [
  enem23(92, 'natureza', 'Biologia: nutrição',
    'Os mais antigos cozinhavam o feijão na panela de ferro a fim de acabar com a palidez de seus filhos. Alguns chegavam até a colocar um prego enferrujado nesse cozimento para liberar o ferro contido nele. Sabe-se que esse elemento pode ser encontrado na sua forma metálica ou iônica, sendo essencial para a manutenção da vida humana.\n\nAs estratégias citadas eram utilizadas com o objetivo de',
    ['tratar a diarreia.', 'prevenir a anemia.', 'evitar as verminoses.', 'remediar o raquitismo.', 'combater a febre amarela.'], 'B'),
  enem23(95, 'natureza', 'Biologia: fisiologia animal',
    'As aves apresentam dois tipos de músculos em seus corpos: vermelhos e brancos. Aves migratórias como garças, gansos e patos selvagens têm os músculos vermelhos bem desenvolvidos, com ampla rede de vasos sanguíneos. Nas viagens por grandes distâncias, tais músculos são fundamentais, pois favorecem o(a)',
    ['execução de manobras.', 'metabolismo corpóreo elevado.', 'manutenção da aerodinâmica.', 'deslocamento a grandes velocidades.', 'capacidade de voo em grandes altitudes.'], 'B'),
  enem23(96, 'natureza', 'Química: estequiometria',
    'Existe no comércio um produto antimofo constituído por uma embalagem com tampa perfurada contendo cloreto de cálcio anidro, $\\mathrm{CaCl_2}$. Uma vez aberto o lacre, essa substância absorve a umidade ambiente, transformando-se em cloreto de cálcio di-hidratado, $\\mathrm{CaCl_2 \\cdot 2H_2O}$.\n\nConsidere a massa molar da água igual a $18\\ \\mathrm{g\\ mol^{-1}}$, e a massa molar do cloreto de cálcio anidro igual a $111\\ \\mathrm{g\\ mol^{-1}}$.\n\nNa hidratação da substância presente no antimofo, o ganho percentual, em massa, é mais próximo de',
    ['14%', '16%', '24%', '32%', '75%'], 'D'),
  enem23(97, 'natureza', 'Biologia: hormônios vegetais',
    'Um garoto comprou vários abacates na feira, mas descobriu que eles não estavam maduros o suficiente para serem consumidos. Sua mãe recomendou que ele colocasse os abacates em um recipiente fechado, pois isso aceleraria seu amadurecimento. Com certa dúvida, o garoto realizou esta experiência: colocou alguns abacates no recipiente e deixou os demais em uma fruteira aberta. Surpreendendo-se, ele percebeu que os frutos que estavam no recipiente fechado amadureceram mais rapidamente.\n\nA aceleração desse processo é causada por',
    ['acúmulo de gás etileno.', 'redução da umidade do ar.', 'aumento da concentração de $\\mathrm{CO_2}$.', 'diminuição da intensidade luminosa.', 'isolamento do contato com $\\mathrm{O_2}$ atmosférico.'], 'A'),
  enem23(99, 'natureza', 'Biologia: parasitologia',
    'A leishmaniose visceral é uma zoonose causada por um protozoário do gênero *Leishmania* que é encontrado em diversos tecidos. Ela é transmitida ao homem de forma indireta, por vetores do ambiente doméstico. O cão é considerado um importante hospedeiro desse protozoário, podendo ou não apresentar os sintomas da doença, como perda de peso, anemia, ferimentos na pele, diarreia, conjuntivite e insuficiência renal. Em uma região que sofre com alta incidência dessa doença, uma campanha do centro de zoonoses buscou verificar a presença desse protozoário nos cães para tentar controlar a doença.\n\nEm qual material biológico dos cães a presença desse protozoário representa risco de transmissão dessa zoonose?',
    ['Urina.', 'Saliva.', 'Fezes.', 'Sangue.', 'Secreção ocular.'], 'D'),
  enem23(102, 'natureza', 'Química orgânica: oxidação',
    'As cetonas fazem parte de famílias olfativas encontradas em muitos alimentos. A molécula de hexan-3-ona é um exemplo desses compostos voláteis responsáveis pelo aroma, podendo ser obtida por processos energéticos realizados em meio ácido, na presença de oxidantes como o permanganato de potássio.\n\nPara se produzir esse composto volátil em laboratório, deve-se oxidar a molécula de',
    ['hexanal.', 'hexan-1-ol.', 'hexan-3-ol.', 'hex-1-en-1-ol.', 'ácido hexanoico.'], 'C'),
  enem23(105, 'natureza', 'Biologia: tecidos vegetais',
    'Barbatimão é o nome popular de uma árvore cuja casca é utilizada para fins medicinais. Essa casca é constituída principalmente de dois tecidos vegetais: periderme e floema. A extração da casca tem levado à morte muitos indivíduos dessa espécie, quando o corte retira um anel completo ao longo da circunferência do tronco. Aqueles que têm parte da casca retirada sem completar essa circunferência podem sobreviver.\n\nA morte desses indivíduos, decorrente da retirada do anel completo da casca, é provocada pela interrupção da',
    ['fotossíntese.', 'transpiração.', 'troca de gases.', 'formação de brotos.', 'nutrição das raízes.'], 'E'),
  enem23(108, 'natureza', 'Física: indução eletromagnética',
    'O fogão por indução funciona a partir do surgimento de uma corrente elétrica induzida no fundo da panela, com consequente transformação de energia elétrica em calor por efeito Joule. A principal vantagem desses fogões é a eficiência energética, que é substancialmente maior que a dos fogões convencionais.\n\nA corrente elétrica mencionada é induzida por',
    ['radiação.', 'condução.', 'campo elétrico variável.', 'campo magnético variável.', 'ressonância eletromagnética.'], 'D'),
  enem23(112, 'natureza', 'Física: ondas e difração',
    'Informações digitais — dados — são gravadas em discos ópticos, como CD e DVD, na forma de cavidades microscópicas. A gravação e a leitura óptica dessas informações são realizadas por um laser (fonte de luz monocromática). Quanto menores as dimensões dessas cavidades, mais dados são armazenados na mesma área do disco. O fator limitante para a leitura de dados é o espalhamento da luz pelo efeito de difração, fenômeno que ocorre quando a luz atravessa um obstáculo com dimensões da ordem de seu comprimento de onda. Essa limitação motivou o desenvolvimento de lasers com emissão em menores comprimentos de onda, possibilitando armazenar e ler dados em cavidades cada vez menores.\n\nEm qual região espectral se situa o comprimento de onda do laser que otimiza o armazenamento e a leitura de dados em discos de uma mesma área?',
    ['Violeta.', 'Azul.', 'Verde.', 'Vermelho.', 'Infravermelho.'], 'A'),
  enem23(138, 'matematica', 'Probabilidade',
    'Visando atrair mais clientes, o gerente de uma loja anunciou uma promoção em que cada cliente que realizar uma compra pode ganhar um voucher para ser usado em sua próxima compra. Para ganhar seu voucher, o cliente precisa retirar, ao acaso, uma bolinha de dentro de cada uma das duas urnas A e B disponibilizadas pelo gerente, nas quais há apenas bolinhas pretas e brancas. Atualmente, a probabilidade de se escolher, ao acaso, uma bolinha preta na urna A é igual a 20% e a probabilidade de se escolher uma bolinha preta na urna B é 25%. Ganha o voucher o cliente que retirar duas bolinhas pretas, uma de cada urna.\n\nCom o passar dos dias, o gerente percebeu que, para a promoção ser viável aos negócios, era preciso alterar a probabilidade de acerto do cliente sem alterar a regra da promoção. Para isso, resolveu alterar a quantidade de bolinhas brancas na urna B de forma que a probabilidade de um cliente ganhar o voucher passasse a ser menor ou igual a 1%. Sabe-se que a urna B tem 4 bolinhas pretas e que, em ambas as urnas, todas as bolinhas têm a mesma probabilidade de serem retiradas.\n\nQual é o número mínimo de bolinhas brancas que o gerente deve adicionar à urna B?',
    ['20', '60', '64', '68', '80'], 'C'),
  enem23(141, 'matematica', 'Probabilidade',
    'No alojamento de uma universidade, há alguns quartos com o padrão superior ao dos demais. Um desses quartos ficou disponível, e muitos estudantes se candidataram para morar no local. Para escolher quem ficará com o quarto, um sorteio será realizado. Para esse sorteio, cartões individuais com os nomes de todos os estudantes inscritos serão depositados em uma urna, sendo que, para cada estudante de primeiro ano, será depositado um único cartão com seu nome; para cada estudante de segundo ano, dois cartões com seu nome; e, para cada estudante de terceiro ano, três cartões com seu nome. Foram inscritos 200 estudantes de primeiro ano, 150 de segundo ano e 100 de terceiro ano. Todos os cartões têm a mesma probabilidade de serem sorteados.\n\nQual a probabilidade de o vencedor do sorteio ser um estudante de terceiro ano?',
    ['$\\frac{1}{2}$', '$\\frac{1}{3}$', '$\\frac{1}{8}$', '$\\frac{2}{9}$', '$\\frac{3}{8}$'], 'E'),
  enem23(142, 'matematica', 'Geometria espacial: volume do cilindro',
    'A água utilizada pelos 75 moradores de um vilarejo provém de um reservatório de formato cilíndrico circular reto cujo raio da base mede 5 metros, sempre abastecido no primeiro dia de cada mês por caminhões-pipa. Cada morador desse vilarejo consome, em média, 200 litros de água por dia.\n\nNo mês de junho de um determinado ano, o vilarejo festejou o dia do seu padroeiro e houve um gasto extra de água nos primeiros 20 dias. Passado esse período, as pessoas verificaram a quantidade de água presente no reservatório e constataram que o nível da coluna de água estava em 1,5 metro. Decidiram, então, fazer um racionamento de água durante os 10 dias seguintes. Considere 3 como aproximação para $\\pi$.\n\nQual é a quantidade mínima de água, em litro, que cada morador, em média, deverá economizar por dia, de modo que o reservatório não fique sem água nos próximos 10 dias?',
    ['50', '60', '80', '140', '150'], 'A'),
  enem23(143, 'matematica', 'Porcentagem',
    'Em janeiro do ano passado, a direção de uma fábrica abriu uma creche para os filhos de seus funcionários, com 10 salas, cada uma com capacidade para atender 10 crianças a cada ano. As vagas são sorteadas entre os filhos dos funcionários inscritos, enquanto os não contemplados pelo sorteio formam uma lista de espera. No ano passado, a lista de espera teve 400 nomes e, neste ano, esse número cresceu 10%.\n\nA direção da fábrica realizou uma pesquisa e constatou que a lista de espera para o próximo ano terá a mesma quantidade de nomes da lista de espera deste ano. Decidiu, então, construir, ao longo desse ano, novas salas para a creche, também com capacidade de atendimento para 10 crianças cada, de modo que o número de nomes na lista de espera no próximo ano seja 25% menor que o deste ano.\n\nO número mínimo de salas que deverão ser construídas é',
    ['10.', '11.', '13.', '30.', '33.'], 'B'),
  enem23(158, 'matematica', 'Função e lucro',
    'Um pescador tem um custo fixo diário de R\\$ 900,00 com combustível, iscas, manutenção de seu barco e outras pequenas despesas. Ele vende cada quilograma de peixe por R\\$ 5,00. Sua meta é obter um lucro mínimo de R\\$ 800,00 por dia. Sozinho, ele consegue, ao final de um dia de trabalho, pescar 180 kg de peixe, o que é suficiente apenas para cobrir o custo fixo diário. Portanto, precisa contratar ajudantes, pagando para cada um R\\$ 250,00 por dia de trabalho. Além desse valor, 4% da receita obtida pela venda de peixe é repartida igualmente entre os ajudantes. Considerando o tamanho de seu barco, ele pode contratar até 5 ajudantes. Ele sabe que com um ajudante a pesca diária é de 300 kg e que, a partir do segundo ajudante contratado, aumenta-se em 100 kg a quantidade de peixe pescada por ajudante em um dia de trabalho.\n\nA quantidade mínima de ajudantes que esse pescador precisa contratar para conseguir o lucro diário pretendido é',
    ['1.', '2.', '3.', '4.', '5.'], 'D'),
  enem23(159, 'matematica', 'Função exponencial',
    'Um agricultor é informado sobre um método de proteção para sua lavoura que consiste em inserir larvas específicas, de rápida reprodução. A reprodução dessas larvas faz com que sua população multiplique-se por 10 a cada 3 dias e, para evitar eventuais desequilíbrios, é possível cessar essa reprodução aplicando-se um produto X. O agricultor decide iniciar esse método com 100 larvas e dispõe de 5 litros do produto X, cuja aplicação recomendada é de exatamente 1 litro para cada população de 200 000 larvas. A quantidade total do produto X de que ele dispõe deverá ser aplicada de uma única vez.\n\nQuantos dias após iniciado esse método o agricultor deverá aplicar o produto X?',
    ['2', '4', '6', '12', '18'], 'D'),
  enem23(160, 'matematica', 'Análise combinatória',
    'Ao realizar o cadastro em um aplicativo de investimentos, foi solicitado ao usuário que criasse uma senha, sendo permitido o uso somente dos seguintes caracteres:\n\n- algarismos de 0 a 9;\n- 26 letras minúsculas do alfabeto;\n- 26 letras maiúsculas do alfabeto;\n- 6 caracteres especiais !, @, #, \\$, \\*, &.\n\nTrês tipos de estruturas para senha foram apresentadas ao usuário:\n\n- tipo I: formada por quaisquer quatro caracteres distintos, escolhidos dentre os permitidos;\n- tipo II: formada por cinco caracteres distintos, iniciando por três letras, seguidas por um algarismo e, ao final, um caractere especial;\n- tipo III: formada por seis caracteres distintos, iniciando por duas letras, seguidas por dois algarismos e, ao final, dois caracteres especiais.\n\nConsidere $p_1$, $p_2$ e $p_3$ as probabilidades de se descobrirem ao acaso, na primeira tentativa, as senhas dos tipos I, II e III, respectivamente.\n\nNessas condições, o tipo de senha que apresenta a menor probabilidade de ser descoberta ao acaso, na primeira tentativa, é o',
    ['tipo I, pois $p_1 < p_2 < p_3$.', 'tipo I, pois tem menor quantidade de caracteres.', 'tipo II, pois tem maior quantidade de letras.', 'tipo III, pois $p_3 < p_2 < p_1$.', 'tipo III, pois tem maior quantidade de caracteres.'], 'A'),
  enem23(161, 'matematica', 'Matemática financeira: juros compostos',
    'Uma loja vende seus produtos de duas formas: à vista ou financiado em três parcelas mensais iguais. Para definir o valor dessas parcelas nas vendas financiadas, a loja aumenta em 20% o valor do produto à vista e divide esse novo valor por 3. A primeira parcela deve ser paga no ato da compra, e as duas últimas, em 30 e 60 dias após a compra.\n\nUm cliente da loja decidiu comprar, de forma financiada, um produto cujo valor à vista é R\\$ 1 500,00.\n\nUtilize 5,29 como aproximação para $\\sqrt{28}$.\n\nA taxa mensal de juros compostos praticada nesse financiamento é de',
    ['6,7%', '10%', '20%', '21,5%', '23,3%'], 'D'),
  enem23(162, 'matematica', 'Função afim',
    'Para concretar a laje de sua residência, uma pessoa contratou uma construtora. Tal empresa informa que o preço $y$ do concreto bombeado é composto de duas partes: uma fixa, chamada de taxa de bombeamento, e uma variável, que depende do volume $x$ de concreto utilizado. Sabe-se que a taxa de bombeamento custa R\\$ 500,00 e que o metro cúbico do concreto bombeado é de R\\$ 250,00.\n\nA expressão que representa o preço $y$ em função do volume $x$, em metro cúbico, é',
    ['$y = 250x$', '$y = 500x$', '$y = 750x$', '$y = 250x + 500$', '$y = 500x + 250$'], 'D'),
  enem23(168, 'matematica', 'Probabilidade',
    'Em um colégio público, a admissão no primeiro ano se dá por sorteio. Neste ano há 55 candidatos, cujas inscrições são numeradas de 01 a 55. O sorteio de cada número de inscrição será realizado em etapas, utilizando-se duas urnas. Da primeira urna será sorteada uma bola, dentre bolas numeradas de 0 a 9, que representará o algarismo das unidades do número de inscrição a ser sorteado e, em seguida, da segunda urna, será sorteada uma bola para representar o algarismo das dezenas desse número. Depois do primeiro sorteio, e antes de se sortear o algarismo das dezenas, as bolas que estarão presentes na segunda urna serão apenas aquelas cujos números formam, com o algarismo já sorteado, um número de 01 a 55.\n\nAs probabilidades de os candidatos de inscrição número 50 e 02 serem sorteados são, respectivamente,',
    ['$\\frac{1}{50}$ e $\\frac{1}{60}$', '$\\frac{1}{50}$ e $\\frac{1}{50}$', '$\\frac{1}{50}$ e $\\frac{1}{10}$', '$\\frac{1}{55}$ e $\\frac{1}{54}$', '$\\frac{1}{100}$ e $\\frac{1}{100}$'], 'A'),
  enem23(170, 'matematica', 'Função quadrática',
    'Analisando as vendas de uma empresa, o gerente concluiu que o montante diário arrecadado, em milhar de real, poderia ser calculado pela expressão $V(x) = \\frac{x^2}{4} - 10x + 105$, em que os valores de $x$ representam os dias do mês, variando de 1 a 30.\n\nUm dos fatores para avaliar o desempenho mensal da empresa é verificar qual é o menor montante diário $V_0$ arrecadado ao longo do mês e classificar o desempenho conforme as categorias apresentadas a seguir, em que as quantidades estão expressas em milhar de real.\n\n- Ótimo: $V_0 \\geq 24$\n- Bom: $20 \\leq V_0 < 24$\n- Normal: $10 \\leq V_0 < 20$\n- Ruim: $4 \\leq V_0 < 10$\n- Péssimo: $V_0 < 4$\n\nNo caso analisado, qual seria a classificação do desempenho da empresa?',
    ['Ótimo.', 'Bom.', 'Normal.', 'Ruim.', 'Péssimo.'], 'D'),
];

export const sourceLabel = (s: QuestionSource) => `${s.exam} ${s.year}${s.booklet ? `, ${s.booklet}` : ''}, questão ${s.number}`;

export function realCount(areas: EnemArea[], bank: RealQuestion[] = REAL_QUESTIONS): number {
  return bank.filter((q) => areas.includes(q.area)).length;
}

/** Simulado completo (Premium): como no ENEM de verdade, até 45 questões por área. */
export const FULL_PER_AREA = 45;

/** Quantas questões o simulado terá: até `perArea` de cada área, dentro do que existe no banco. */
export function realMockSize(areas: EnemArea[], perArea: number, bank: RealQuestion[] = REAL_QUESTIONS): number {
  return areas.reduce((n, a) => n + Math.min(perArea, bank.filter((q) => q.area === a).length), 0);
}

/** Sorteia até `perArea` questões reais de cada área, sem repetir, e embaralha a ordem das áreas não. */
export function pickRealQuestions(areas: EnemArea[], perArea: number, bank: RealQuestion[] = REAL_QUESTIONS, rand: () => number = Math.random): RealQuestion[] {
  const out: RealQuestion[] = [];
  for (const a of areas) {
    const pool = bank.filter((q) => q.area === a);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    out.push(...pool.slice(0, perArea));
  }
  return out;
}

export async function createRealMock(repo: Repo, areas: EnemArea[], perArea: number, title?: string): Promise<EnemMockRecord> {
  const questions = pickRealQuestions(areas, perArea);
  if (!questions.length) throw new Error('Ainda não há questões de provas reais para essas áreas.');
  const used = [...new Set(questions.map((q) => q.area))];
  const rec: EnemMockRecord = { id: newId('enem_'), createdAt: nowIso(), kind: 'real', areas: used, questions, answers: questions.map(() => null), finishedAt: null, timeMs: 0, ...(title ? { title } : {}) };
  await saveEnemMock(repo, rec);
  return rec;
}
