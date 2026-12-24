import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { coreText } from './coreText';
import { setDictForTests } from './i18n';
import en from '../locales/en.json';

afterEach(() => setDictForTests('pt', {}));
const core = ['planner/planner.ts', 'engine/grading.ts'].map((f) => readFileSync(new URL(`../../../../packages/core/src/${f}`, import.meta.url), 'utf8')).join('\n');

describe('mensagens do planejador e da correção', () => {
  it('em português ficam como vieram', () => {
    expect(coreText('Lacuna 2: esperado "célula".')).toBe('Lacuna 2: esperado "célula".');
    expect(coreText('Frase desconhecida.')).toBe('Frase desconhecida.');
  });

  it('em inglês: frase com valores, data no formato do idioma e frase composta', () => {
    setDictForTests('en', en);
    expect(coreText('Lacuna 2: esperado "célula".')).toBe('Blank 2: expected "célula".');
    expect(coreText('Estender o prazo até 05/03/2027.')).toBe('Extend the deadline to 3/5/2027.');
    expect(coreText('Reduzir o objetivo para "conhecer o conteúdo".')).toBe('Lower the goal to "know the content".');
    expect(coreText('O objetivo precisa de cerca de 10h, mas há 8h disponíveis (já descontando uma folga de 10%). Mesmo reduzindo revisões e exercícios extras, nem todo o conteúdo cabe no prazo.'))
      .toBe('The goal needs about 10h, but only 8h are available (already leaving 10% spare). Even with fewer reviews and extra exercises, not all the content fits before the deadline.');
    expect(coreText('Frase desconhecida.')).toBe('Frase desconhecida.');
  });

  it('as frases fixas ainda existem no core (se o core mudar o texto, este teste avisa)', () => {
    for (const s of ['Confira o sinal do resultado.', 'Incluir mais dias da semana no cronograma.', 'Nem todas as atividades couberam nos dias disponíveis.', 'O plano usa quase todo o tempo disponível; perder dias pode torná-lo inviável.', 'Adicionamos sessões de reforço nas unidades em que você está com dificuldade.', 'Não há dias de estudo disponíveis entre o início e o prazo escolhido.', 'Mesmo reduzindo revisões e exercícios extras, nem todo o conteúdo cabe no prazo.', 'Para caber no prazo, reduzimos exercícios extras e revisões das unidades menos importantes.', 'Não entendi o número digitado. Use, por exemplo, 3,5 ou 7/2.', 'O valor está na ordem de grandeza errada — confira conversões de unidade ou vírgulas.'])
      expect(core).toContain(s);
    for (const s of ['Lacuna ${i + 1}: esperado', 'Correto! Atenção à grafia:', 'Faltou mencionar:', 'itens estão na ordem relativa correta', 'O erro está no passo', 'unidade(s) com estudo reduzido para caber no prazo', 'Estudar cerca de', 'Estender o prazo até', 'Reduzir o objetivo para', 'já descontando uma folga de'])
      expect(core).toContain(s);
  });
});
