/**
 * Temas da redação do Enem (prova principal de cada ano), como divulgados pelo Inep.
 * Conferidos em 19/12/2026 em listas de cursinhos e na Agência Gov (2026).
 */
export const PAST_ENEM_THEMES: { year: number; theme: string }[] = [
  { year: 2026, theme: 'A valorização do Sistema Único de Saúde (SUS) como direito universal' },
  { year: 2025, theme: 'Perspectivas acerca do envelhecimento na sociedade brasileira' },
  { year: 2024, theme: 'Desafios para a valorização da herança africana no Brasil' },
  { year: 2023, theme: 'Desafios para o enfrentamento da invisibilidade do trabalho de cuidado realizado pela mulher no Brasil' },
  { year: 2022, theme: 'Desafios para a valorização de comunidades e povos tradicionais no Brasil' },
  { year: 2021, theme: 'Invisibilidade e registro civil: garantia de acesso à cidadania no Brasil' },
  { year: 2020, theme: 'O estigma associado às doenças mentais na sociedade brasileira' },
  { year: 2019, theme: 'Democratização do acesso ao cinema no Brasil' },
  { year: 2018, theme: 'Manipulação do comportamento do usuário pelo controle de dados na internet' },
  { year: 2017, theme: 'Desafios para a formação educacional de surdos no Brasil' },
  { year: 2016, theme: 'Caminhos para combater a intolerância religiosa no Brasil' },
  { year: 2015, theme: 'A persistência da violência contra a mulher na sociedade brasileira' },
  { year: 2014, theme: 'Publicidade infantil em questão no Brasil' },
  { year: 2013, theme: 'Efeitos da implantação da Lei Seca no Brasil' },
  { year: 2012, theme: 'O movimento imigratório para o Brasil no século XXI' },
  { year: 2011, theme: 'Viver em rede no século XXI: os limites entre o público e o privado' },
  { year: 2010, theme: 'O trabalho na construção da dignidade humana' },
  { year: 2009, theme: 'O indivíduo frente à ética nacional' },
  { year: 2008, theme: 'Como preservar a floresta Amazônica: suspender imediatamente o desmatamento; dar incentivos financeiros a proprietários que deixarem de desmatar ou aumentar a fiscalização e aplicar multas a quem desmatar?' },
  { year: 2007, theme: 'O desafio de se conviver com a diferença' },
  { year: 2006, theme: 'O poder de transformação da leitura' },
  { year: 2005, theme: 'O trabalho infantil na realidade brasileira' },
  { year: 2004, theme: 'Como garantir a liberdade de informação e evitar abusos nos meios de comunicação?' },
  { year: 2003, theme: 'A violência na sociedade brasileira: como mudar as regras desse jogo?' },
  { year: 2002, theme: 'O direito de votar: como fazer dessa conquista um meio para promover as transformações sociais de que o Brasil necessita?' },
  { year: 2001, theme: 'Desenvolvimento e preservação ambiental: como conciliar os interesses em conflito?' },
  { year: 2000, theme: 'Direitos da criança e do adolescente: como enfrentar esse desafio nacional?' },
  { year: 1999, theme: 'Cidadania e participação social' },
  { year: 1998, theme: 'Viver e aprender' },
];

/**
 * Palpites do Study Quest para treinar: assuntos em debate no Brasil.
 * NÃO são temas oficiais nem previsão garantida.
 */
export const GUESSED_THEMES: string[] = [
  'Desafios para o uso ético da inteligência artificial no Brasil',
  'Caminhos para combater a desinformação nas redes sociais no Brasil',
  'Impactos das apostas on-line na vida financeira dos brasileiros',
  'Desafios para a saúde mental de jovens na era digital',
  'Os efeitos dos eventos climáticos extremos nas cidades brasileiras',
  'Caminhos para garantir a segurança alimentar no Brasil',
  'Desafios para a inclusão digital na educação pública brasileira',
  'A violência nas escolas e os caminhos para a convivência pacífica',
];

export type ThemeChoice = { kind: 'livre' } | { kind: 'enem'; year: number } | { kind: 'palpite'; index: number };

/** Texto do tema que vai para a correção (o tema livre é o que a pessoa digitou). */
export function themeText(c: ThemeChoice, free: string): string {
  if (c.kind === 'enem') return PAST_ENEM_THEMES.find((t) => t.year === c.year)?.theme ?? free;
  if (c.kind === 'palpite') return GUESSED_THEMES[c.index] ?? free;
  return free;
}

/** Valor do <select>: 'livre', 'enem:2024', 'palpite:3'. */
export function encodeChoice(c: ThemeChoice): string {
  return c.kind === 'livre' ? 'livre' : c.kind === 'enem' ? `enem:${c.year}` : `palpite:${c.index}`;
}
export function decodeChoice(v: string): ThemeChoice {
  const [k, n] = v.split(':');
  if (k === 'enem' && PAST_ENEM_THEMES.some((t) => t.year === Number(n))) return { kind: 'enem', year: Number(n) };
  if (k === 'palpite' && Number(n) >= 0 && Number(n) < GUESSED_THEMES.length) return { kind: 'palpite', index: Number(n) };
  return { kind: 'livre' };
}
