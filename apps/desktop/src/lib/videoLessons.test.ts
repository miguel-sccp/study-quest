import { describe, expect, it } from 'vitest';
import { VIDEO_CHANNELS, videoSearchUrl, videoSubject } from './videoLessons';

describe('videoaulas', () => {
  it('acha a matéria pelo nome da matéria antes do título', () => {
    expect(videoSubject(['História', 'Revolução Francesa'])).toBe('historia');
    expect(videoSubject(['Física', 'Função horária da posição'])).toBe('fisica');
    expect(videoSubject([null, 'Introdução ao Python', 'Variáveis'])).toBe('programacao');
    expect(videoSubject(['Política', 'Três Poderes'])).toBe('politica');
  });
  it('sem pista nenhuma usa a lista geral', () => {
    expect(videoSubject(['Minhas anotações', 'Capítulo 1'])).toBe('geral');
  });
  it('toda matéria tem pelo menos 2 canais', () => {
    for (const list of Object.values(VIDEO_CHANNELS)) expect(list.length).toBeGreaterThanOrEqual(2);
  });
  it('monta a busca no YouTube com o tema e o canal', () => {
    const url = videoSearchUrl('Revolução Francesa', 'Universo Narrado');
    expect(url.startsWith('https://www.youtube.com/results?search_query=')).toBe(true);
    expect(decodeURIComponent(url.split('=')[1]!)).toBe('Revolução Francesa Universo Narrado');
    expect(decodeURIComponent(videoSearchUrl('Mitose').split('=')[1]!)).toBe('Mitose aula');
  });
});
