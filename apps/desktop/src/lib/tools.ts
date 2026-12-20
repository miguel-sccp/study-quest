import { detectCodeLanguage, type CodeLang } from './codeRunner';
import { detectLanguageLesson } from './translator';

/** Ferramentinhas das lições, cada uma aparece na matéria em que faz sentido. Nome sempre no diminutivo. */
export type ToolId = 'terminal' | 'tabuleiro' | 'tradutor' | 'calculadora';

export const TOOL_NAMES: Record<ToolId, string> = {
  terminal: 'terminalzinho',
  tabuleiro: 'tabuleirozinho',
  tradutor: 'tradutorzinho',
  calculadora: 'calculadorazinha',
};

export const TOOL_PITCH: Record<ToolId, string> = {
  terminal: 'Praticar no terminalzinho: escreva o código, rode e a IA corrige',
  tabuleiro: 'Jogar no tabuleirozinho: pratique o que a lição ensinou contra o app',
  tradutor: 'Abrir o tradutorzinho: traduza frases e ouça a pronúncia',
  calculadora: 'Abrir a calculadorazinha: confira as contas da lição',
};

export interface LessonTools {
  list: ToolId[];
  codeLang?: CodeLang;
  language?: string;
}

const CHESS = /\bxadrez\b|\bchess\b|\benxadrismo\b|\bxeque[- ]mate\b/i;
const MATH = /\bmatem[aá]tica\b|\bf[ií]sica\b|\bqu[ií]mica\b|\bestat[ií]stica\b|\b[aá]lgebra\b|\bgeometria\b|\btrigonometria\b|\bc[aá]lculo\b|\bequa[çc][aã]o|\bfun[çc][aã]o (afim|quadr[aá]tica|exponencial|logar[ií]tmica)|\bporcentagem\b|\bjuros\b|\bprogress[aã]o (aritm|geom)|\bmatrizes?\b|\blogaritmo|\bcinem[aá]tica\b|\bestequiometria\b/i;

export function detectLessonTools(titles: string[], bodies: string[]): LessonTools {
  const list: ToolId[] = [];
  const out: LessonTools = { list };
  const codeLang = detectCodeLanguage(titles, bodies);
  if (codeLang) { list.push('terminal'); out.codeLang = codeLang; }
  const titleText = titles.join(' \n ');
  if (CHESS.test(titleText)) list.push('tabuleiro');
  const language = detectLanguageLesson(titles);
  if (language) { list.push('tradutor'); out.language = language; }
  const formulas = bodies.filter((b) => /\$[^$]+\$/.test(b)).length;
  if (!codeLang && (MATH.test(titleText) || formulas >= 2)) list.push('calculadora');
  return out;
}
