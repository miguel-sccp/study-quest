import type { AiRequest, AiRouter } from '@sq/core';

/** Tradutorzinho das lições de idioma: tradução pela IA, com uma dica curta de vocabulário ou gramática. */

export interface Idioma { id: string; label: string; voice: string }

export const IDIOMAS: Idioma[] = [
  { id: 'pt', label: 'Português', voice: 'pt-BR' },
  { id: 'en', label: 'Inglês', voice: 'en-US' },
  { id: 'es', label: 'Espanhol', voice: 'es-ES' },
  { id: 'fr', label: 'Francês', voice: 'fr-FR' },
  { id: 'de', label: 'Alemão', voice: 'de-DE' },
  { id: 'it', label: 'Italiano', voice: 'it-IT' },
  { id: 'ja', label: 'Japonês', voice: 'ja-JP' },
  { id: 'zh', label: 'Chinês', voice: 'zh-CN' },
  { id: 'ko', label: 'Coreano', voice: 'ko-KR' },
  { id: 'la', label: 'Latim', voice: 'it-IT' },
];

export const idioma = (id: string) => IDIOMAS.find((i) => i.id === id) ?? IDIOMAS[1]!;

const WORDS: [RegExp, string][] = [
  [/\bingl[eê]s\b|\benglish\b/i, 'en'],
  [/\bespanhol\b|\bespañol\b|\bcastelhano\b/i, 'es'],
  [/\bfranc[eê]s\b|\bfran[çc]ais\b/i, 'fr'],
  [/\balem[aã]o\b|\bdeutsch\b/i, 'de'],
  [/\bitaliano\b/i, 'it'],
  [/\bjapon[eê]s\b|\bnihongo\b/i, 'ja'],
  [/\bchin[eê]s\b|\bmandarim\b/i, 'zh'],
  [/\bcoreano\b/i, 'ko'],
  [/\blatim\b/i, 'la'],
];

/** Lição de idioma? Devolve o idioma estudado (pelo título da trilha ou da lição), ou null. */
export function detectLanguageLesson(titles: string[]): string | null {
  const t = titles.join(' \n ');
  for (const [re, id] of WORDS) if (re.test(t)) return id;
  return null;
}

export function buildTranslateRequest(text: string, from: string, to: string): AiRequest {
  return {
    system: 'Você é um professor de idiomas para estudantes brasileiros. Traduz com naturalidade e explica em português do Brasil.',
    messages: [{
      role: 'user',
      content: [
        `Traduza do ${idioma(from).label} para o ${idioma(to).label}.`,
        'Na PRIMEIRA linha, só a tradução, sem aspas.',
        'Depois de uma linha em branco, uma dica curta (até 40 palavras) em português: uma palavra ou estrutura que vale aprender nesta frase.',
        to === 'ja' || to === 'zh' || to === 'ko' ? 'Na dica, inclua também a pronúncia em letras do nosso alfabeto.' : '',
        '',
        'TEXTO:',
        text.slice(0, 2000),
      ].filter(Boolean).join('\n'),
    }],
    maxTokens: 600,
    temperature: 0.2,
  };
}

export function parseTranslation(text: string): { translation: string; tip: string } {
  const t = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const [first, ...rest] = t.split(/\n\s*\n/);
  return { translation: (first ?? '').trim().replace(/^["“](.*)["”]$/s, '$1'), tip: rest.join('\n\n').trim() };
}

export async function translate(router: AiRouter, text: string, from: string, to: string) {
  const r = await router.chat('tutor', buildTranslateRequest(text, from, to));
  return parseTranslation(r.text);
}
