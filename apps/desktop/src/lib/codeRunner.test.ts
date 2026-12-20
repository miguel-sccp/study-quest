import { describe, expect, it } from 'vitest';
import { buildPredictRequest, buildReviewRequest, detectCodeLanguage, errorText, parsePredicted, parseReview, runJavaScript } from './codeRunner';

describe('detectCodeLanguage', () => {
  it('acha a linguagem pelo título da trilha', () => {
    expect(detectCodeLanguage(['Java · Orientação a objetos', 'Classes'], [])).toBe('java');
    expect(detectCodeLanguage(['JavaScript · Funções', 'Arrow functions'], [])).toBe('javascript');
    expect(detectCodeLanguage(['Python básico'], [])).toBe('python');
    expect(detectCodeLanguage(['Banco de dados · SQL', 'SELECT'], [])).toBe('sql');
    expect(detectCodeLanguage(['C++ · Ponteiros'], [])).toBe('cpp');
  });
  it('usa os blocos de código da lição', () => {
    expect(detectCodeLanguage(['Lógica', 'Laços'], ['Veja:\n```py\nfor i in range(3): print(i)\n```'])).toBe('python');
  });
  it('programação sem linguagem vira Python', () => {
    expect(detectCodeLanguage(['Lógica de programação', 'Variáveis'], [])).toBe('python');
  });
  it('não liga o terminal em outras matérias', () => {
    expect(detectCodeLanguage(['Biologia · Células', 'Mitocôndria'], ['A célula tem organelas.'])).toBeNull();
    expect(detectCodeLanguage(['Matemática · Funções'], ['$$f(x)=2x$$'])).toBeNull();
  });
});

describe('saída prevista e correção', () => {
  it('tira cercas e separa erro', () => {
    expect(parsePredicted('```\nOlá\n```')).toEqual({ output: 'Olá', predicted: true, where: 'ia' });
    expect(parsePredicted('ERRO: falta ponto e vírgula na linha 3')).toEqual({ output: '', error: 'falta ponto e vírgula na linha 3', predicted: true, where: 'ia' });
  });
  it('lê o veredito da primeira linha', () => {
    expect(parseReview('CERTO\nMuito bem!')).toEqual({ verdict: 'certo', feedback: 'Muito bem!' });
    expect(parseReview('**QUASE**\nFalta tratar o zero.').verdict).toBe('quase');
    expect(parseReview('ERRADO').verdict).toBe('errado');
    expect(parseReview('Seu código está bom.').verdict).toBe('quase');
  });
  it('os pedidos levam o código e a entrada', () => {
    const p = buildPredictRequest('java', 'class Main {}', '5');
    expect(p.messages[0]!.content).toContain('class Main {}');
    expect(p.messages[0]!.content).toContain('ENTRADA');
    const r = buildReviewRequest({ lang: 'python', exercise: 'Some dois números', code: 'print(1+1)', input: '', result: { output: '2\n', predicted: true } });
    expect(r.messages[0]!.content).toContain('SAÍDA PREVISTA');
  });
  it('mensagens de erro em português', () => {
    expect(errorText({ name: 'InternalError', message: 'interrupted' })).toContain('foi parado');
    expect(errorText({ name: 'ReferenceError', message: "'x' is not defined" })).toBe("ReferenceError: 'x' is not defined");
  });
});

describe('runJavaScript', () => {
  it('roda e mostra a saída', async () => {
    const r = await runJavaScript('const a = [1, 2, 3];\nconsole.log("soma", a.reduce((x, y) => x + y, 0));\nconsole.log({ ok: true });');
    expect(r.error).toBeUndefined();
    expect(r.output).toBe('soma 6\n{"ok":true}\n');
  });
  it('lê a entrada com prompt()', async () => {
    const r = await runJavaScript('const n = Number(prompt());\nconsole.log(n * 2);', '21\n');
    expect(r.output).toBe('42\n');
  });
  it('mostra o erro do programa', async () => {
    const r = await runJavaScript('console.log("antes");\nnaoExiste();');
    expect(r.output).toBe('antes\n');
    expect(r.error).toMatch(/ReferenceError/);
  });
  it('para laço infinito', async () => {
    const r = await runJavaScript('while (true) {}', '', 300);
    expect(r.error).toMatch(/foi parado/);
  });
  it('não enxerga nada do app', async () => {
    const r = await runJavaScript('console.log(typeof fetch, typeof window, typeof document, typeof require)');
    expect(r.output).toBe('undefined undefined undefined undefined\n');
  });
});
