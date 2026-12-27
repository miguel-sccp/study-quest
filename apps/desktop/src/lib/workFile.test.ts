import { describe, expect, it } from 'vitest';
import { safeWorkName, workFileProblem, workFileType } from './workFile';

describe('arquivo do trabalho', () => {
  it('aceita PDF, Word e foto, e recusa o resto', () => {
    expect(workFileType('Trabalho de História.PDF')).toBe('application/pdf');
    expect(workFileProblem({ name: 'foto.jpeg', size: 10 })).toBeNull();
    expect(workFileProblem({ name: 'virus.exe', size: 10 })).toBeTruthy();
    expect(workFileProblem({ name: 'sem-final', size: 10 })).toBeTruthy();
    expect(workFileProblem({ name: 'grande.pdf', size: 11 * 1024 * 1024 })).toBeTruthy();
  });
  it('limpa o nome sem perder o final, e nunca deixa barra', () => {
    expect(safeWorkName('Trabalho de História (versão 2).pdf')).toBe('Trabalho-de-Historia-versao-2.pdf');
    expect(safeWorkName('../../outro/aluno.pdf')).toBe('outro-aluno.pdf');
    expect(safeWorkName('???.docx')).toBe('trabalho.docx');
  });
});
