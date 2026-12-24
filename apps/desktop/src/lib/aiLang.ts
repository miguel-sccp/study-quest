import type { AiRequest } from '@sq/core';
import { getLang, langNameForAi } from './i18n';

/**
 * Telas em inglês ou espanhol: pede à IA para escrever no idioma escolhido o texto que o aluno lê.
 * Em português o pedido não muda. O formato (JSON, palavras-código, código, fórmulas) continua igual,
 * porque o app lê a resposta. Vai no fim das instruções (system) para valer mais que o "em português" delas.
 */
export function inUserLang(req: AiRequest, extra = ''): AiRequest {
  if (getLang() === 'pt') return req;
  const lang = langNameForAi();
  const rule =
    `IMPORTANTE (idioma): o aluno usa o app em ${lang}. Escreva em ${lang} todo o texto que o aluno vai ler ` +
    '(explicações, comentários, títulos, enunciados, alternativas, dicas e mensagens), mesmo que as instruções acima, o material, ' +
    'a questão ou o texto do aluno estejam em português e mesmo que as instruções peçam português. Não traduza nem mude: nomes de ' +
    'campos e o formato do JSON, palavras-código pedidas acima, código de programação, fórmulas e trechos citados do texto do aluno.' +
    (extra ? ` ${extra}` : '');
  return { ...req, system: req.system ? `${req.system}\n\n${rule}` : rule };
}
