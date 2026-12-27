import { fmtDate, t, tk } from './i18n';

/**
 * Traduz as mensagens prontas que vêm do @sq/core (planejador e correção das respostas).
 * O core monta as frases em português com valores no meio; aqui cada formato vira uma frase
 * com {variáveis} do dicionário. Frase que não estiver na lista aparece como veio (português).
 * Se mudar o texto no core (planner/planner.ts, engine/grading.ts), mude aqui também.
 */
const FIXED = [
  tk('Não há dias de estudo disponíveis entre o início e o prazo escolhido.'),
  tk('Mesmo reduzindo revisões e exercícios extras, nem todo o conteúdo cabe no prazo.'),
  tk('Para caber no prazo, reduzimos exercícios extras e revisões das unidades menos importantes.'),
  tk('O plano usa quase todo o tempo disponível; perder dias pode torná-lo inviável.'),
  tk('Adicionamos sessões de reforço nas unidades em que você está com dificuldade.'),
  tk('Nem todas as atividades couberam nos dias disponíveis.'),
  tk('Incluir mais dias da semana no cronograma.'),
  tk('Não entendi o número digitado. Use, por exemplo, 3,5 ou 7/2.'),
  tk('Confira o sinal do resultado.'),
  tk('Você está no caminho, mas falta uma ideia importante na resposta.'),
  tk('Ainda falta a ideia principal da resposta.'),
  tk('Sua alternativa também está certa: vale o mesmo que a esperada.'),
  tk('O valor está na ordem de grandeza errada — confira conversões de unidade ou vírgulas.'),
];
/** Nomes que vêm do core e a tela mostra com t(): conquistas (engine/achievements.ts) e níveis de domínio. */
export const CORE_LABELS = [
  tk('Primeiro passo'), tk('Conclua sua primeira lição.'),
  tk('Ritmo de estudo'), tk('Conclua 25 lições.'),
  tk('Chefe derrotado'), tk('Vença um desafio final de unidade.'),
  tk('Unidade completa'), tk('Conclua todas as etapas de uma unidade.'),
  tk('Trilha concluída'), tk('Conclua todas as unidades de uma trilha.'),
  tk('Base sólida'), tk('Domine 10 conceitos (acertos consistentes em formas diferentes).'),
  tk('Repertório'), tk('Domine 50 conceitos.'),
  tk('Volta por cima'), tk('Recupere 5 conceitos que você tinha esquecido.'),
  tk('Memória afiada'), tk('Acerte 50 questões em revisões espaçadas.'),
  tk('Meta batida'), tk('Atinja a meta de acertos em um simulado.'),
  tk('Uma semana firme'), tk('Cumpra a meta diária 7 dias seguidos.'),
  tk('Hábito formado'), tk('Cumpra a meta diária 30 dias seguidos.'),
  tk('novo'), tk('aprendendo'), tk('familiar'), tk('proficiente'), tk('dominado'),
];
const FIXED_SET = new Set(FIXED);

/** Palavras que entram no meio de uma frase e também se traduzem. */
const WORDS = [tk('resolver exercícios típicos'), tk('conhecer o conteúdo')];
const WORD_SET = new Set(WORDS);

type Pattern = { re: RegExp; key: string; rest?: boolean };
const PATTERNS: Pattern[] = [
  { re: /^O objetivo precisa de cerca de (.+?), mas há (.+?) disponíveis \(já descontando uma folga de (\d+)%\)\. (.+)$/, key: tk('O objetivo precisa de cerca de {a}, mas há {b} disponíveis (já descontando uma folga de {c}%).'), rest: true },
  { re: /^(\d+) unidade com estudo reduzido para caber no prazo\.$/, key: tk('{a} unidade com estudo reduzido para caber no prazo.') },
  { re: /^(\d+) unidades com estudo reduzido para caber no prazo\.$/, key: tk('{a} unidades com estudo reduzido para caber no prazo.') },
  { re: /^Estudar cerca de (.+) por dia\.$/, key: tk('Estudar cerca de {a} por dia.') },
  { re: /^Estender o prazo até (.+)\.$/, key: tk('Estender o prazo até {a}.') },
  { re: /^Reduzir o objetivo para "(.+)"\.$/, key: tk('Reduzir o objetivo para "{a}".') },
  { re: /^Lacuna (\d+): aceita, mas a grafia correta é "(.*)"\.$/, key: tk('Lacuna {a}: aceita, mas a grafia correta é "{b}".') },
  { re: /^Lacuna (\d+): esperado "(.*)"\.$/, key: tk('Lacuna {a}: esperado "{b}".') },
  { re: /^Correto! Atenção à grafia: "(.*)"\.$/, key: tk('Correto! Atenção à grafia: "{a}".') },
  { re: /^Confira a lacuna (\d+)\.$/, key: tk('Confira a lacuna {a}.') },
  { re: /^(\d+) de (\d+) pares estão certos\.$/, key: tk('{a} de {b} pares estão certos.') },
  { re: /^Faltou mencionar: (.*)\.$/, key: tk('Faltou mencionar: {a}.') },
  { re: /^(\d+) de (\d+) itens estão na ordem relativa correta\.$/, key: tk('{a} de {b} itens estão na ordem relativa correta.') },
  { re: /^"(.*)" corresponde a "(.*)"\.$/, key: tk('"{a}" corresponde a "{b}".') },
  { re: /^O erro está no passo (\d+)\.$/, key: tk('O erro está no passo {a}.') },
];

export function coreText(s: string): string {
  if (FIXED_SET.has(s)) return t(s);
  for (const p of PATTERNS) {
    const m = p.re.exec(s);
    if (!m) continue;
    const groups = m.slice(1);
    const rest = p.rest ? groups.pop()! : null;
    const vars: Record<string, string> = {};
    groups.forEach((g, i) => {
      const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(g);
      vars['abcdefgh'[i]!] = WORD_SET.has(g) ? t(g) : br ? fmtDate(`${br[3]}-${br[2]}-${br[1]}`) : g;
    });
    const out = t(p.key, vars);
    return rest ? `${out} ${coreText(rest)}` : out;
  }
  return s;
}
