import { pureNumber, unifySymbols } from '../engine/answerText';
import { hasTwoAnswers } from '../engine/options';
import { reactionsIn, unbalanced } from '../engine/reactions';
import { normalizeText } from '../engine/text';

/**
 * Conferências que o app faz sozinho no que a IA escreve, sem gastar outro pedido:
 * contas que não fecham, dinheiro da época errada, citação de fonte que a IA não tem como saber
 * e o que não pode faltar em cada assunto. Erram para o lado seguro: na dúvida, não acusam.
 */

// ── Contas ───────────────────────────────────────────────────────────────────

const NUM = String.raw`-?\d+(?:[.,]\d+)?`;
const EQUATION = new RegExp(String.raw`(?<![\w.,)\]}²³^%])(?<![*/+\-^]\s*)(${NUM}(?:\s*[*/+-]\s*${NUM})+)\s*([=~])\s*(${NUM})(?![\d.,]*\d)(?!\s*(?:[*/^+(]|-\s*\d|%|x\s*10|[²³]))(?![a-zA-Z²³])`, 'g');

/** Tira a roupa do LaTeX de contas simples: \frac{6,41}{2} \approx 1{,}96 → (6,41/2) ~ 1,96. */
function plainMath(s: string): string {
  return unifySymbols(s.replace(/\{,\}/g, ',').replace(/\{\.\}/g, '.'))
    .replace(/\\[dt]?frac\s*\{\s*(-?[\d.,]+)\s*\}\s*\{\s*(-?[\d.,]+)\s*\}/g, '$1/$2')
    .replace(/\\(?:cdot|times)(?![a-zA-Z])/g, '*')
    .replace(/\\div(?![a-zA-Z])|÷/g, '/')
    .replace(/\\(?:approx|simeq|cong)(?![a-zA-Z])|≈|≅|≃/g, '~')
    .replace(/\\[,;:! ]|\\q?quad(?![a-zA-Z])/g, ' ')
    .replace(/\$/g, ' ');
}

const toNumber = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

function evaluate(expr: string): number | null {
  const tokens = expr.match(new RegExp(String.raw`(?<=[\d]\s*)[*/+-]|${NUM}`, 'g'));
  if (!tokens || tokens.length % 2 === 0) return null;
  const values = [toNumber(tokens[0]!)];
  const signs: string[] = [];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i]!;
    const v = toNumber(tokens[i + 1]!);
    if (!Number.isFinite(v)) return null;
    if (op === '*') values[values.length - 1]! *= v;
    else if (op === '/') {
      if (v === 0) return null;
      values[values.length - 1]! /= v;
    } else {
      signs.push(op);
      values.push(v);
    }
  }
  return values.slice(1).reduce((acc, v, i) => (signs[i] === '-' ? acc - v : acc + v), values[0]!);
}

/**
 * Contas só com números que não fecham ("6,41/2 ≈ 1,96"). Devolve cada uma como está escrita.
 * Arredondamento normal passa; conta com unidade no meio, potência ou número com ponto de milhar não é olhada.
 */
export function wrongSums(text: string): string[] {
  const out: string[] = [];
  const s = plainMath(text);
  for (const m of s.matchAll(EQUATION)) {
    const [all, expr, , result] = m as unknown as [string, string, string, string];
    if (/\d{1,3}\.\d{3}(?!\d)/.test(all)) continue; // 1.500 pode ser mil e quinhentos
    const value = evaluate(expr);
    const said = toNumber(result);
    if (value == null || !Number.isFinite(value) || !Number.isFinite(said)) continue;
    // "1889 - 1930 = 41 anos": o sinal não importa em conta de datas.
    if (/^(?:1\d|20)\d\d\s*-\s*(?:1\d|20)\d\d$/.test(expr.trim()) && Math.abs(value) === Math.abs(said)) continue;
    const decimals = /[.,](\d+)$/.exec(result)?.[1]?.length ?? 0;
    const exact = decimals === 0 && !/[/.,]/.test(expr);
    const tolerance = exact ? 1e-9 : Math.max(1.001 * 10 ** -decimals, Math.abs(value) * 0.01);
    if (Math.abs(value - said) > tolerance) out.push(all.trim());
  }
  return out;
}

// ── Dinheiro e inflação ──────────────────────────────────────────────────────

/** Preço em reais num ano anterior ao real (julho de 1994), sem dizer que é valor de hoje. */
export function moneyBeforeReal(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((s) => /R\\?\$\s?\d/.test(s) && /\b1[5-9]\d\d\b/.test(s))
    .filter((s) => {
      const years = [...s.matchAll(/\b(1[5-9]\d\d|20\d\d)\b/g)].map((m) => Number(m[1]));
      return years.every((y) => y < 1994) && !/hoje|atua(?:l|is)|equival|corrigid|convertid/i.test(s);
    })
    .map((s) => s.trim().slice(0, 160));
}

/** "Inflação de 48% = perdeu quase metade do poder de compra": a perda é 1 − 1/(1 + inflação). */
export function wrongInflationLoss(text: string): string[] {
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?])\s+|\n+/)) {
    const inflation = /infla[çc][ãa]o[^.!?]{0,60}?(\d+(?:,\d+)?)\s*\\?%/i.exec(s);
    if (!inflation || !/poder de compra|perde[ru]|perda/i.test(s)) continue;
    const i = toNumber(inflation[1]!) / 100;
    const real = 1 - 1 / (1 + i);
    const rest = s.slice(inflation.index + inflation[0].length);
    const pct = /(\d+(?:,\d+)?)\s*\\?%/.exec(rest);
    const said = pct ? toNumber(pct[1]!) / 100 : /metade/i.test(rest) ? 0.5 : /um ter[çc]o/i.test(rest) ? 1 / 3 : null;
    if (said != null && Math.abs(said - real) > 0.06) out.push(s.trim().slice(0, 160));
  }
  return out;
}

// ── Fonte inventada ──────────────────────────────────────────────────────────

const AGENCIES = 'IBGE|Inep|Ipea|Datafolha|Ibope|FGV|Fiocruz|INPE|Embrapa|OMS|ONU|Unesco|Unicef|FAO|OCDE|Banco Mundial|Minist[ée]rio d[aeo]s? \\p{Lu}\\p{L}+';

/**
 * Texto que cita dado de instituição ou obra de autor de verdade. A IA escreve de cabeça, sem consultar
 * nada: numa questão nova, essa citação pode ser inventada, então a questão não é usada.
 */
export function unverifiableSource(text: string): string | null {
  const s = text.replace(/\s+/g, ' ');
  const data = new RegExp(`(?:segundo|dados?|pesquisa|levantamento|relat[óo]rio|censo|estat[íi]sticas?|de acordo com|conforme)[^.!?]{0,50}?(?<!\\p{L})(?:${AGENCIES})(?!\\p{L})`, 'u').exec(s);
  if (data) return data[0];
  const work = /(?:poema|versos?|soneto|estrofe|trecho|fragmento|excerto|cr[ôo]nica|conto|romance|can[çc][ãa]o|letra)s?(?:\s+\p{Ll}+){0,3}\s+(?:de|do|da)\s+\p{Lu}\p{L}+(?:\s+(?:de|da|do|dos|das|\p{Lu}\p{L}+))*/u.exec(s);
  if (work) return work[0];
  const credit = /\((?:\p{Lu}[\p{L}.]+[ ,]+){1,5}[^()]{0,60}(?:1[5-9]|20)\d\d[^()]{0,20}\)|Dispon[íi]vel em|Adaptado de|Acesso em/u.exec(s);
  return credit ? credit[0] : null;
}

// ── O que não pode faltar ────────────────────────────────────────────────────

/**
 * Assuntos em que a IA já deixou de fora o principal. `when` olha o nome da trilha e da lição.
 * Cada item vale se aparecer qualquer uma das formas separadas por "|".
 */
const ESSENTIALS: { track: RegExp; lesson: RegExp; must: string[]; fact: string }[] = [
  {
    track: /ditadura|regime militar|golpe de (?:19)?64|governo militar/,
    lesson: /1964|golpe|antecedente|causa|crise|origem|origens|contexto|caminho|jango|goulart/,
    must: ['João Goulart|Jango|Goulart', 'renúncia de Jânio Quadros|Jânio', 'reformas de base', 'parlamentarismo|parlamentarista', 'Guerra Fria'],
    fact: 'João Goulart assumiu em 1961 com o parlamentarismo, e o plebiscito de janeiro de 1963 trouxe de volta o presidencialismo. O golpe foi entre 31 de março e 1º de abril de 1964.',
  },
  {
    track: /ditadura|regime militar|governo militar/,
    lesson: /repress|censura|ai-?5|ato institucional|anos de chumbo|autoritar|endurec/,
    must: ['AI-5|Ato Institucional nº 5|Ato Institucional n. 5|Ato Institucional número 5', 'censura', 'tortura', 'Médici'],
    fact: 'O AI-5 é de 13 de dezembro de 1968, no governo Costa e Silva. Médici governou de 1969 a 1974.',
  },
  {
    track: /ditadura|regime militar|governo militar/,
    lesson: /abertura|redemocrat|diretas|fim d|transi[cç]|anistia/,
    must: ['Geisel', 'Figueiredo', 'Lei da Anistia|anistia', 'Diretas Já', 'Tancredo Neves|Tancredo'],
    fact: 'Geisel governou de 1974 a 1979. A Lei da Anistia é de 1979, no governo Figueiredo. A emenda das Diretas foi rejeitada em 1984. Tancredo Neves venceu a eleição indireta em 1985 e morreu sem tomar posse; assumiu José Sarney.',
  },
  {
    track: /era vargas|getulio|vargas|estado novo/,
    lesson: /governo provisorio|consolida|1932|1934|constitucionalista/,
    must: ['Governo Provisório', 'Revolução Constitucionalista|1932', 'Código Eleitoral|voto feminino|voto secreto', 'Constituição de 1934', 'Ministério do Trabalho'],
    fact: 'No Governo Provisório (1930 a 1934), Vargas fechou o Congresso, nomeou interventores para os estados e criou o Ministério do Trabalho, em 1930. O Código Eleitoral de 1932 trouxe o voto secreto e o voto feminino. São Paulo fez a Revolução Constitucionalista em julho de 1932. A Constituição de julho de 1934 previu a Justiça do Trabalho, que só começou a funcionar em 1941. A CLT é de 1943: não é desse período.',
  },
  {
    track: /era vargas|getulio|vargas|estado novo/,
    lesson: /1930|revolu|causa|origem|crise|chegada|antecedente/,
    must: ['café com leite|café-com-leite', 'crise de 1929|quebra da bolsa', 'Júlio Prestes', 'João Pessoa', 'Aliança Liberal'],
    fact: 'O café com leite era o revezamento de São Paulo e Minas Gerais na presidência da República. Washington Luís indicou o paulista Júlio Prestes e quebrou o acordo. A Aliança Liberal juntou Minas Gerais, Rio Grande do Sul e Paraíba, com Getúlio Vargas para presidente e João Pessoa para vice. Júlio Prestes venceu a eleição de março de 1930. João Pessoa foi assassinado em julho, e a revolução começou em outubro de 1930.',
  },
  {
    track: /era vargas|getulio|vargas|estado novo/,
    lesson: /estado novo|1937|ditadura|golpe/,
    must: ['Plano Cohen', 'Constituição de 1937|Polaca', 'DIP|Departamento de Imprensa e Propaganda', 'CLT|Consolidação das Leis do Trabalho'],
    fact: 'O Plano Cohen (1937) era falso e serviu de pretexto para o golpe de novembro de 1937. O DIP é de 1939 e a CLT é de 1943.',
  },
  {
    track: /revolucao francesa/,
    lesson: /causa|origem|antecedente|crise|contexto|antigo regime|inicio/,
    must: ['Terceiro Estado|3º Estado', 'Luís XVI', 'Estados Gerais|Assembleia dos Estados', 'Iluminismo|iluminista', 'crise financeira|crise econômica|dívida'],
    fact: 'Os Estados Gerais se reuniram em maio de 1789, a Bastilha caiu em 14 de julho e a Declaração dos Direitos do Homem e do Cidadão é de agosto de 1789.',
  },
  {
    track: /guerra fria/,
    lesson: /origem|causa|inicio|contexto|bipolar|que foi|introdu/,
    must: ['Estados Unidos|EUA', 'União Soviética|URSS', 'capitalismo|capitalista', 'socialismo|socialista|comunismo', 'Doutrina Truman|Plano Marshall'],
    fact: 'A Doutrina Truman é de 1947, a OTAN é de 1949 e o Pacto de Varsóvia é de 1955.',
  },
  {
    track: /independencia do brasil/,
    lesson: /causa|processo|caminho|antecedente|origem|contexto|1822|1808/,
    must: ['1808|vinda da família real|chegada da corte', 'Revolução do Porto|Revolução Liberal do Porto', 'Dom Pedro|D. Pedro', 'José Bonifácio'],
    fact: 'A corte chegou em 1808, a Revolução do Porto é de 1820, o Dia do Fico é 9 de janeiro de 1822 e a independência é 7 de setembro de 1822.',
  },
];

/** Itens obrigatórios para esta lição, pelo nome da trilha, da lição e o objetivo. */
export function essentialsFor(track: string, lesson: string): string[] {
  const t = normalizeText(track);
  const l = normalizeText(lesson);
  return ESSENTIALS.find((e) => e.track.test(t) && e.lesson.test(l))?.must ?? [];
}

/** Fatos de livro didático em que a IA já trocou nome, lugar ou data: vão no pedido da lição. */
export function factsFor(track: string, lesson: string): string[] {
  const t = normalizeText(track);
  const l = normalizeText(lesson);
  const e = ESSENTIALS.find((x) => x.track.test(t) && x.lesson.test(l));
  return [...(e ? [e.fact] : []), ...subjectFacts(`${t} ${l}`)];
}

/** Trocas que a IA já fez fora de História. Valem pelo assunto, na lição, no teste de nível e no simulado. */
const SUBJECT_FACTS: { when: RegExp; fact: string }[] = [
  {
    when: /fotossintese|clorofila|cloroplasto|pigmento/,
    fact: 'A clorofila b tem o grupo aldeído (CHO); no mesmo lugar, a clorofila a tem metila (CH3). As clorofilas a e b absorvem luz azul-violeta e vermelha e refletem a verde. Os carotenoides absorvem azul e violeta e refletem amarelo, laranja ou vermelho. Luz, gás carbônico e temperatura podem limitar a fotossíntese: só pergunte qual limita se o enunciado mostrar por dados que os outros sobram.',
  },
  {
    when: /fotossintese|fase clara|fotofosforilacao|fotolise/,
    fact: 'Na fase clara, os elétrons vão da água para o fotossistema II, depois plastoquinona, citocromo b6f, plastocianina, fotossistema I, ferredoxina, enzima FNR e NADP⁺, nesta ordem. A equação é NADP⁺ + 2 e⁻ + H⁺ → NADPH. Na fotólise, 2 H₂O → 4 H⁺ + 4 e⁻ + O₂: cada molécula de água libera 2 elétrons. Um fóton só não quebra a água: são 4 excitações do fotossistema II para cada O₂. O citocromo b6f bombeia (não "bombardeia") prótons para dentro do tilacoide. A fase clara entrega à fase escura ATP e NADPH; o gradiente de prótons só serve para fazer o ATP. Na fase escura, a rubisco fixa o CO₂ e o NADPH reduz o composto de 3 carbonos (3-PGA) depois disso.',
  },
  {
    when: /cadeia alimentar|teia alimentar|trofic|piramide ecolog|fluxo de energia|ecossistema|ecologia/,
    fact: 'Os produtores são o 1º nível trófico, os consumidores primários (herbívoros) o 2º, os secundários o 3º e os terciários o 4º: consumidor terciário não é terceiro nível. Coelho, gafanhoto, boi e rato são exemplos de consumidor primário; sapo, cobra e aranha, de secundário. Pela regra dos 10%, cada nível passa cerca de um décimo da energia ao seguinte: 10 000 kcal nos produtores viram 1 000 nos primários, 100 nos secundários e 10 nos terciários. A energia vai num sentido só e se perde como calor; quem circula é a matéria. Decompositores são fungos e bactérias; minhoca é detritívora.',
  },
  {
    when: /historia do brasil|brasil colon|economia colonial|acucar/,
    fact: 'A produção de açúcar do Brasil colonial entrou em crise na segunda metade do século XVII, por causa da concorrência do açúcar das Antilhas, depois da expulsão dos holandeses em 1654. O café só ganhou peso no século XIX: não foi a causa.',
  },
  {
    when: /clima|koppen|geografia/,
    fact: 'Na classificação de Köppen, Af é o equatorial úmido, sem estação seca; Am é o de monção; Aw é o tropical com inverno seco; Cfa é o subtropical úmido; BSh é o semiárido quente. Para distinguir Af, Am e Aw, o enunciado tem que dizer como a chuva se divide no ano.',
  },
  {
    when: /concordancia|gramatica|portugues|linguagens/,
    fact: 'Com "a maioria de", "grande parte de", "metade de" e parecidos seguidos de nome no plural, o verbo pode ficar no singular ou no plural: não pergunte qual é a forma certa.',
  },
];

export function subjectFacts(subject: string): string[] {
  const s = normalizeText(subject);
  return SUBJECT_FACTS.filter((f) => f.when.test(s)).map((f) => f.fact);
}

/** Trocas conhecidas de quem participou do quê: a lição com uma delas é refeita. */
const WRONG_FACTS: { when: RegExp; bad: RegExp; /** Com isto na frase, ela pode estar comparando ou negando: não acusa. */ unless?: RegExp; right: string }[] = [
  {
    when: /alianca liberal/,
    bad: /(?:sao paulo|pernambuco|bahia|rio de janeiro)[^.;]{0,40}(?:formaram|formou|criaram|criou|fundaram|integraram|compunham|uniram|uniu|juntaram)|(?:formada|composta|criada|integrada|fundada|unir|uniu|uniram|aliou|aliaram|juntou)[^.;]{0,60}(?:sao paulo|pernambuco|bahia)/,
    right: 'a Aliança Liberal foi formada por Minas Gerais, Rio Grande do Sul e Paraíba',
  },
  {
    when: /alianca dos fazendeiros/,
    bad: /alianca dos fazendeiros/,
    right: 'não houve uma "Aliança dos Fazendeiros" no governo Vargas',
  },
  {
    when: /clorofila a\b/,
    bad: /clorofila a (?:tem|possui|apresenta|contem|carrega|traz|com)\b[^.;,]{0,40}(?:aldeido|\bcho\b)/,
    unless: /\bnao\b|metil|ch3/,
    right: 'quem tem o grupo aldeído é a clorofila b; a clorofila a tem metila',
  },
  {
    when: /clorofila b\b/,
    bad: /clorofila b nao absorve[^.;,]{0,30}vermelh/,
    right: 'a clorofila b também absorve luz vermelha',
  },
  {
    when: /carotenoide/,
    bad: /carotenoides? nao absorvem?[^.;,]{0,30}azul/,
    right: 'os carotenoides absorvem luz azul',
  },
  {
    when: /\baf\b/,
    bad: /\baf\b[^.;]{0,40}moncao|moncao[^.;]{0,20}\baf\b/,
    unless: /\bam\b|\bnao\b/,
    right: 'o clima de monção é o Am; Af é o equatorial úmido',
  },
  {
    when: /plastocianina/,
    bad: /(?:plastocianina[^.;]{0,60}(?:ferredoxina|fe-?s\b|fnr)|(?:ferredoxina|fe-?s\b|fnr)[^.;]{0,60}plastocianina)[^.;]{0,40}(?:ate|para|ao) o? ?(?:fotossistema i\b|psi\b|ps i\b)/,
    right: 'ferredoxina e FNR vêm depois do fotossistema I; antes dele estão plastoquinona, citocromo b6f e plastocianina',
  },
  {
    when: /rubisco/,
    bad: /(?:reduz\w*|reducao)[^.;]{0,30}(?:co2|gas carbonico|dioxido de carbono)[^.;]{0,20}(?:na|pela|com a) rubisco|rubisco reduz/,
    unless: /\bnao\b/,
    right: 'a rubisco fixa o CO2; quem é reduzido pelo NADPH é o 3-PGA, depois',
  },
  {
    when: /foton/,
    bad: /foton[^.;]{0,120}suficiente[^.;]{0,60}(?:agua|fotolise)/,
    unless: /\bnao\b/,
    right: 'um fóton só não quebra a água: são 4 excitações para cada O2',
  },
  {
    when: /acucar|\bcana\b/,
    bad: /\bcafe\b[^.;]{0,160}(?:principa|decisiv|causou|provocou|levou|motivo|causa)[^.;]{0,80}(?:queda|declinio|crise|decadencia)/,
    unless: /\bnao\b|antilhas|seculo xix/,
    right: 'o açúcar colonial caiu pela concorrência das Antilhas; o café só cresceu no século XIX',
  },
];

export function wrongFacts(text: string): string[] {
  const out = new Set<string>();
  for (const s of text.split(/(?<=[.!?;])\s+|\n+/)) {
    const n = normalizeText(unifySymbols(s).replace(/\^/g, ''));
    for (const f of WRONG_FACTS) if (f.when.test(n) && f.bad.test(n) && !f.unless?.test(n)) out.add(f.right);
  }
  // NADP⁺ + 2 e⁻ + 2 H⁺ → NADPH, sem o H⁺ que sobra: a carga não fecha.
  for (const r of reactionsIn(text)) {
    if (r.right.has('NADPH') && r.left.get('NADP^+') === r.right.get('NADPH') && (r.left.get('H^+') ?? 0) - (r.right.get('H^+') ?? 0) > r.right.get('NADPH')!) out.add('NADP⁺ + 2 e⁻ + H⁺ → NADPH: só um H⁺ entra no NADPH');
  }
  return [...out];
}

/** Fórmula química da lição em que os átomos não fecham. */
export function unbalancedFormula(formula: string): boolean {
  return reactionsIn(formula).some(unbalanced);
}

const SMALL = new Set(['para', 'com', 'dos', 'das', 'uma', 'que', 'como', 'entre', 'sobre', 'pela', 'pelo']);

/** O texto fala deste item? Aceita alternativas com "|" e não exige a frase igual. */
export function mentions(text: string, item: string): boolean {
  const t = ` ${normalizeText(text).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  return item.split('|').some((alt) => {
    const a = normalizeText(alt).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (!a) return false;
    if (t.includes(` ${a} `)) return true;
    const words = a.split(' ').filter((w) => (w.length > 3 && !SMALL.has(w)) || /\d/.test(w));
    if (words.length < 2) return words.length === 1 && t.includes(` ${words[0]!.slice(0, Math.max(5, words[0]!.length - 2))}`);
    return words.filter((w) => t.includes(` ${w.slice(0, Math.max(4, w.length - 2))}`)).length >= Math.ceil(words.length * 0.7);
  });
}

/** Itens que faltaram. Os da lista do app (com "|") são todos obrigatórios; dos que a IA planejou, até 1/3 pode faltar. */
export function missingTopics(text: string, must: string[], planned: string[] = []): string[] {
  const hard = must.filter((m) => !mentions(text, m)).map((m) => m.split('|')[0]!);
  const soft = planned.filter((m) => !mentions(text, m));
  return soft.length > planned.length / 3 ? [...hard, ...soft] : hard;
}

// ── "Fonte: material, p. N" ──────────────────────────────────────────────────

/**
 * O trecho pode mesmo ter saído desta página do material? Compara as palavras de conteúdo: se quase
 * nenhuma está na página, a IA citou a fonte à toa. Texto curto demais para julgar passa.
 */
export function supportedByPage(body: string, sourceText: string, page: number): boolean {
  const parts = sourceText.split(/\[p\. ?(\d+)\]/);
  let text = '';
  for (let i = 1; i < parts.length; i += 2) if (Number(parts[i]) === page) text += ` ${parts[i + 1]}`;
  if (!text.trim()) return true;
  const stems = (s: string) => new Set((normalizeText(s).match(/\p{L}{5,}/gu) ?? []).map((w) => w.slice(0, 5)));
  const said = stems(body);
  if (said.size < 5) return true;
  const there = stems(text);
  return [...said].filter((w) => there.has(w)).length / said.size >= 0.3;
}

// ── Tema sem sentido ─────────────────────────────────────────────────────────

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjklç', 'zxcvbnm', '1234567890'];

/** "🦄🦄 asdfgh qwerty zzz": só figurinhas ou teclas batidas. Sigla (DNA, HTML) e palavra curta passam. */
export function looksLikeNonsense(text: string): boolean {
  const words = normalizeText(text).match(/\p{L}+/gu) ?? [];
  if (!words.length) return !/\d/.test(text);
  return words.every((w) => {
    if (/^(\p{L})\1+$/u.test(w)) return true;
    if (w.length >= 4 && KEYBOARD_ROWS.some((r) => r.includes(w) || [...r].reverse().join('').includes(w))) return true;
    return w.length >= 6 && !/[aeiouy]/.test(w) && /^[a-z]+$/.test(w);
  });
}

/** Valor numérico de uma alternativa ("R$ 40,00", "$3,20$ m/s²"), para comparar com a explicação. */
export function optionNumber(option: string): number | null {
  const s = plainMath(option).replace(/R\\?|\\(?:text|mathrm)\{[^{}]*\}/g, ' ').trim();
  const m = /^(-?\d+(?:[.,]\d+)?)(?!\d)/.exec(s);
  const v = m ? pureNumber(m[1]!) : null;
  return v?.length === 1 ? v[0]! : null;
}

/**
 * Valor de uma alternativa com π ou fração, para achar duas que são a mesma resposta: "25π" e "78,5", "1/2" e "0,5".
 * Só olha quando a alternativa é o número (com unidade ou não); texto não entra.
 */
export function optionValue(option: string): { value: number; unit: string; exact: boolean } | null {
  const s = plainMath(option).replace(/\\pi(?![a-zA-Z])/g, 'π').replace(/\\(?:text|mathrm)\{([^{}]*)\}/g, ' $1 ').replace(/R\\?\s?(?=\d)/g, '').trim();
  const m = /^(-?\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?\s*[*·]?\s*(π)?\s*([^\d]*[²³]?\d?)$/.exec(s);
  if (!m || /\d\.\d{3}$/.test(m[1]!)) return null;
  const n = toNumber(m[1]!) / (m[2] ? Number(m[2]) : 1);
  const value = m[3] ? n * Math.PI : n;
  return Number.isFinite(value) ? { value, unit: m[4]!.trim().toLowerCase(), exact: !m[3] && !m[2] } : null;
}

/** Duas alternativas com o mesmo valor escrito de outro jeito: a questão teria duas respostas certas. */
export function sameValueOptions(options: string[]): [number, number] | null {
  const v = options.map(optionValue);
  for (let i = 0; i < v.length; i++)
    for (let j = i + 1; j < v.length; j++) {
      const a = v[i];
      const b = v[j];
      // Dois números comuns só empatam se forem iguais; π e fração aceitam o arredondamento (78,5 ≈ 25π).
      if (!a || !b || (a.unit && b.unit && a.unit !== b.unit)) continue;
      const slack = a.exact && b.exact ? 0 : Math.abs(a.value) * 0.004;
      if (Math.abs(a.value - b.value) <= slack) return [i, j];
    }
  return null;
}

/** "A maioria dos alunos chegou/chegaram": a gramática aceita as duas formas, então a pergunta não tem resposta única. */
export function twoAcceptedForms(text: string): boolean {
  return /concord[âa]ncia|forma verbal|verbo/i.test(text) && /(?<!\p{L})(?:a maioria|a maior parte|grande parte|boa parte|metade|uma por[çc][ãa]o) d[oae]s?(?!\p{L})/iu.test(text);
}

/** Alternativas que dão a mesma resposta: valor igual ("25π" e "78,5"), conta equivalente ou mais de uma PA. */
export function sharedAnswer(prompt: string, options: string[], correct: number[]): boolean {
  const same = sameValueOptions(options);
  return hasTwoAnswers(prompt, options, correct) || (!!same && same.some((i) => correct.includes(i)) && !same.every((i) => correct.includes(i)) && !/algarismo|significativ|casas? decima|arredond|fra[çc][ãa]o|decimal|nota[çc][ãa]o/i.test(prompt));
}
