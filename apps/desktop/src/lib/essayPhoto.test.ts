import { describe, expect, it } from 'vitest';
import { cleanTranscription } from './essayPhoto';

describe('texto lido da foto da redação', () => {
  it('tira bloco de código e aspas em volta', () => {
    expect(cleanTranscription('```\nPrimeiro parágrafo.\n\nSegundo.\n```')).toBe('Primeiro parágrafo.\n\nSegundo.');
    expect(cleanTranscription('"Texto da redação."')).toBe('Texto da redação.');
  });

  it('não deixa mais de uma linha em branco seguida', () => {
    expect(cleanTranscription('A\r\n\r\n\r\n\r\nB')).toBe('A\n\nB');
  });

  it('mantém o texto como a pessoa escreveu', () => {
    expect(cleanTranscription('A sociedade presisa mudar.')).toBe('A sociedade presisa mudar.');
  });
});
