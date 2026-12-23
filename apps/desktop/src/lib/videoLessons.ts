/**
 * Videoaulas: botão "Ver videoaula" no fim da lição. Abre o YouTube no navegador, só com link (nada embutido no app).
 * Cada matéria tem uma lista curta de canais aprovados. O link é uma busca do tema da lição no canal,
 * assim não quebra quando um vídeo sai do ar.
 */
export type VideoSubject =
  | 'matematica' | 'fisica' | 'quimica' | 'biologia' | 'historia' | 'geografia' | 'portugues' | 'redacao'
  | 'programacao' | 'politica' | 'filosofia' | 'ingles' | 'geral';

export const VIDEO_CHANNELS: Record<VideoSubject, string[]> = {
  matematica: ['Equaciona Com Paulo Pereira', 'Professor Ferretto', 'Matemática Rio'],
  fisica: ['Física Total', 'Professor Boaro', 'Professor Ferretto'],
  quimica: ['Descomplica', 'Me Salva!', 'Stoodi'],
  biologia: ['Biologia Total', 'Professor Samuel Cunha', 'Descomplica'],
  historia: ['Universo Narrado', 'Débora Aladim', 'Se Liga Nessa História'],
  geografia: ['Descomplica', 'Me Salva!', 'Stoodi'],
  portugues: ['Professor Noslen', 'Português com Letícia', 'Descomplica'],
  redacao: ['Professor Noslen', 'Descomplica', 'Me Salva!'],
  programacao: ['Curso em Vídeo', 'Filipe Deschamps', 'Código Fonte TV'],
  politica: ['Politize!', 'Descomplica'],
  filosofia: ['Descomplica', 'Me Salva!'],
  ingles: ['Mairo Vergara', 'English in Brazil by Carina Fragozo'],
  geral: ['Descomplica', 'Me Salva!', 'Khan Academy em Português'],
};

// Ordem importa: o primeiro que bater ganha (ex.: "física" antes de "matemática" por causa de fórmulas).
const RULES: [VideoSubject, RegExp][] = [
  ['programacao', /\bprograma[çc][aã]o\b|\bc[oó]digo\b|\bpython\b|\bjava(script)?\b|\btypescript\b|\bhtml\b|\bcss\b|\bc\+\+|\bc#|\balgoritmo|\blinguagem c\b|\bsql\b|\bdesenvolvimento web\b|\bbanco de dados\b|\bkotlin\b|\bgit\b/i],
  ['redacao', /\breda[çc][aã]o\b|\bdisserta[çc][aã]o\b|\btexto dissertativo/i],
  ['fisica', /\bf[ií]sica\b|\bcinem[aá]tica\b|\bdin[aâ]mica\b|\bleis? de newton\b|\beletricidade\b|\b[oó]ptica\b|\btermologia\b|\bondulat[oó]ria\b/i],
  ['quimica', /\bqu[ií]mica\b|\bestequiometria\b|\bliga[çc][oõ]es qu[ií]micas\b|\btabela peri[oó]dica\b|\bmol\b|\b[aá]tomo/i],
  ['biologia', /\bbiologia\b|\bcitologia\b|\bgen[eé]tica\b|\becologia\b|\bbot[aâ]nica\b|\bzoologia\b|\bc[eé]lula|\bevolu[çc][aã]o das esp/i],
  ['matematica', /\bmatem[aá]tica\b|\b[aá]lgebra\b|\bgeometria\b|\btrigonometria\b|\bestat[ií]stica\b|\bprobabilidade\b|\bfun[çc][aã]o\b|\bequa[çc][aã]o|\bmatriz|\bdeterminante|\bprogress[aã]o\b|\blogaritmo|\bporcentagem\b|\bfra[çc][oõ]es\b/i],
  ['historia', /\bhist[oó]ria\b|\brevolu[çc][aã]o\b|\bguerra\b|\bimp[eé]rio\b|\bidade m[eé]dia\b|\bbrasil col[oô]nia\b|\bditadura\b|\bera vargas\b|\bantiguidade\b/i],
  ['geografia', /\bgeografia\b|\bclima\b|\brelevo\b|\bhidrografia\b|\bglobaliza[çc][aã]o\b|\burbaniza[çc][aã]o\b|\bcartografia\b|\bgeopol[ií]tica\b/i],
  ['politica', /\bpol[ií]tica\b|\bsociologia\b|\bcidadania\b|\bdemocracia\b|\btr[eê]s poderes\b|\bconstitui[çc][aã]o\b|\belei[çc][aã]o|\bdireitos humanos\b/i],
  ['filosofia', /\bfilosofia\b|\b[eé]tica\b|\bs[oó]crates\b|\bplat[aã]o\b|\barist[oó]teles\b|\bexistencialismo\b/i],
  ['ingles', /\bingl[eê]s\b|\benglish\b|\bverb to be\b|\bpresent perfect\b|\bsimple past\b/i],
  ['portugues', /\bportugu[eê]s\b|\bgram[aá]tica\b|\bliteratura\b|\binterpreta[çc][aã]o de texto\b|\bconcord[aâ]ncia\b|\bcrase\b|\bpontua[çc][aã]o\b|\bsintaxe\b|\bmorfologia\b/i],
];

/** A matéria da lição, olhando primeiro o nome da matéria, depois a trilha e o título da lição. */
export function videoSubject(texts: (string | null | undefined)[]): VideoSubject {
  for (const t of texts) {
    if (!t) continue;
    for (const [id, re] of RULES) if (re.test(t)) return id;
  }
  return 'geral';
}

/** Busca do tema dentro do canal no YouTube (ou no YouTube todo, sem canal). */
export function videoSearchUrl(topic: string, channel?: string): string {
  const q = [topic.trim(), channel ? channel : 'aula'].filter(Boolean).join(' ');
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}
