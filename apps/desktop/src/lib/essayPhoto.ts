import type { AiRequest } from '@sq/core';
import { builtinChat } from './builtin-ai';
import { t } from './i18n';

/**
 * Redação por foto: a foto da folha vai para a IA do Study Quest só para ler o texto (não é guardada).
 * O aluno confere o texto lido antes de pedir a correção.
 */

const MAX_SIDE = 1800;
const MAX_DATA_URL = 4_000_000;

/** Diminui a foto (lado maior até 1800 px) e devolve como JPEG em data URL. */
export async function photoToDataUrl(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    for (const [side, quality] of [[MAX_SIDE, 0.85], [1400, 0.75], [1100, 0.7]] as const) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error(t('Não foi possível abrir a foto.'));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= MAX_DATA_URL) return url;
    }
  } finally {
    bitmap.close();
  }
  throw new Error(t('A foto é grande demais. Tente tirar a foto mais de perto, só da folha.'));
}

export const TRANSCRIBE_SYSTEM =
  'Você lê fotos de redações escritas à mão por estudantes brasileiros e devolve o texto exatamente como está escrito.';
export const TRANSCRIBE_PROMPT = [
  'Transcreva a redação desta foto.',
  '- Copie exatamente o que está escrito, sem corrigir ortografia, acentos, pontuação nem gramática.',
  '- Mantenha os parágrafos: uma linha em branco entre eles. Junte as linhas de um mesmo parágrafo.',
  '- Se houver título, coloque-o na primeira linha.',
  '- Palavra que não dá para ler: escreva [ilegível].',
  '- Ignore riscos, números de linha e anotações fora do texto.',
  '- Se a foto não tiver uma redação, responda só: SEM_REDACAO',
  'Responda apenas com o texto da redação, sem comentários.',
].join('\n');

/** Limpa a resposta da IA: tira cercas de código e aspas em volta do texto inteiro. */
export function cleanTranscription(text: string): string {
  let s = text.trim().replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim();
  if (/^(["“]).*(["”])$/s.test(s)) s = s.slice(1, -1).trim();
  return s.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}

export async function transcribeEssayPhoto(dataUrl: string): Promise<string> {
  const request = { system: TRANSCRIBE_SYSTEM, messages: [{ role: 'user', content: TRANSCRIBE_PROMPT }], maxTokens: 3000, temperature: 0, image: dataUrl };
  const res = await builtinChat(request as unknown as AiRequest);
  const text = cleanTranscription(res.text);
  if (!text || /^SEM_REDACAO\b/.test(text)) throw new Error(t('Não encontrei uma redação nesta foto. Tire a foto de frente, com boa luz, mostrando a folha inteira.'));
  return text;
}
