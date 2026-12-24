import type { AiRequest, AiRouter } from '@sq/core';
import { cloud, cloudConfigured } from './cloud';
import { t } from './i18n';
import { inUserLang } from './aiLang';

/**
 * Terminalzinho das lições de programação.
 * JavaScript roda de verdade dentro do app, num interpretador isolado (QuickJS em WebAssembly):
 * sem acesso a arquivos, internet ou ao resto do app, com limite de tempo e de memória.
 * As outras linguagens rodam de verdade no servidor (função "executar", que usa o Wandbox, com login).
 * Se o servidor não responder, a IA mostra a saída prevista e o app avisa disso.
 */

export type CodeLang = 'javascript' | 'python' | 'java' | 'c' | 'cpp' | 'csharp' | 'php' | 'sql';

export interface CodeLangInfo {
  id: CodeLang;
  label: string;
  /** Roda de verdade dentro do app (as outras rodam no servidor). */
  runsHere: boolean;
  starter: string;
}

export const CODE_LANGS: CodeLangInfo[] = [
  { id: 'javascript', label: 'JavaScript', runsHere: true, starter: 'console.log("Olá, mundo!");\n' },
  { id: 'python', label: 'Python', runsHere: false, starter: 'print("Olá, mundo!")\n' },
  { id: 'java', label: 'Java', runsHere: false, starter: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Olá, mundo!");\n    }\n}\n' },
  { id: 'c', label: 'C', runsHere: false, starter: '#include <stdio.h>\n\nint main(void) {\n    printf("Olá, mundo!\\n");\n    return 0;\n}\n' },
  { id: 'cpp', label: 'C++', runsHere: false, starter: '#include <iostream>\n\nint main() {\n    std::cout << "Olá, mundo!" << std::endl;\n    return 0;\n}\n' },
  { id: 'csharp', label: 'C#', runsHere: false, starter: 'using System;\n\nclass Program {\n    static void Main() {\n        Console.WriteLine("Olá, mundo!");\n    }\n}\n' },
  { id: 'php', label: 'PHP', runsHere: false, starter: '<?php\necho "Olá, mundo!\\n";\n' },
  { id: 'sql', label: 'SQL', runsHere: false, starter: "SELECT 'Olá, mundo!' AS mensagem;\n" },
];

export const codeLang = (id: CodeLang) => CODE_LANGS.find((l) => l.id === id)!;

const FENCE_ALIASES: Record<string, CodeLang> = {
  js: 'javascript', javascript: 'javascript', node: 'javascript', ts: 'javascript', typescript: 'javascript',
  py: 'python', python: 'python', python3: 'python',
  java: 'java',
  c: 'c',
  cpp: 'cpp', 'c++': 'cpp', cc: 'cpp',
  cs: 'csharp', csharp: 'csharp', 'c#': 'csharp',
  php: 'php',
  sql: 'sql', mysql: 'sql', postgresql: 'sql', sqlite: 'sql',
};

const TITLE_WORDS: [RegExp, CodeLang][] = [
  [/\bjava\b(?!\s*script)/i, 'java'],
  [/\bjava\s*script\b|\bnode(\.js)?\b|\btypescript\b/i, 'javascript'],
  [/\bpython\b/i, 'python'],
  [/\bc\+\+|\bcpp\b/i, 'cpp'],
  [/\bc#|\bc sharp\b|\.net\b/i, 'csharp'],
  [/\bphp\b/i, 'php'],
  [/\bsql\b|\bmysql\b|\bpostgres/i, 'sql'],
  [/\blinguagem c\b|\bem c\b/i, 'c'],
];

const PROGRAMMING_WORDS = /\b(programa[çc][aã]o|programar|algoritmo|l[oó]gica de programa|c[oó]digo|desenvolvimento de software|estrutura de dados)\b/i;

/**
 * A lição é de programação? Olha os blocos de código da lição e depois o título da trilha e da lição.
 * Devolve a linguagem sugerida para o terminal, ou null quando não é programação.
 */
export function detectCodeLanguage(titles: string[], bodies: string[]): CodeLang | null {
  const counts = new Map<CodeLang, number>();
  for (const body of bodies) {
    for (const m of body.matchAll(/```[ \t]*([A-Za-z+#0-9]+)/g)) {
      const lang = FENCE_ALIASES[m[1]!.toLowerCase()];
      if (lang) counts.set(lang, (counts.get(lang) ?? 0) + 1);
    }
  }
  const text = titles.join(' \n ');
  for (const [re, lang] of TITLE_WORDS) if (re.test(text)) return lang;
  if (counts.size) return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  if (PROGRAMMING_WORDS.test(text)) return 'python';
  return null;
}

export interface RunResult {
  output: string;
  error?: string;
  /** true quando a saída foi prevista pela IA (o servidor não respondeu). */
  predicted?: boolean;
  /** Onde rodou: 'app' (JavaScript), 'servidor' ou 'ia'. */
  where?: 'app' | 'servidor' | 'ia';
}

export class RunError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

interface RemoteRun { output?: string; programError?: string; compilerError?: string; status?: string | null; signal?: string }

/** Junta a resposta do servidor numa saída só: erro de compilação, saída e erro do programa. */
export function remoteResult(r: RemoteRun): RunResult {
  const out = r.output ?? '';
  const parts: string[] = [];
  if (r.compilerError?.trim()) parts.push(r.compilerError.trim());
  if (r.programError?.trim()) parts.push(r.programError.trim());
  if (r.signal) parts.push(r.signal === 'Killed' || /kill/i.test(r.signal) ? t('O programa demorou demais ou usou memória demais e foi parado.') : t('O programa foi parado ({sinal}).', { sinal: r.signal }));
  else if (r.status && r.status !== '0' && !parts.length) parts.push(t('O programa terminou com código {codigo}.', { codigo: r.status }));
  return { output: out, error: parts.length ? parts.join('\n') : undefined, where: 'servidor' };
}

/** Roda no servidor; erros de login e de limite viram RunError, falha de rede devolve null (usa a IA). */
export async function runRemote(lang: CodeLang, code: string, input: string): Promise<RunResult | null> {
  if (!cloudConfigured) return null;
  const c = cloud();
  const { data: s } = await c.auth.getSession();
  if (!s.session) throw new RunError('login', t('Entre na sua conta para rodar código no terminalzinho.'));
  const { data, error } = await c.functions.invoke<RemoteRun>('executar', { body: { linguagem: lang, codigo: code, entrada: input } });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body: { code?: string; message?: string } | null = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    if (body?.code === 'login' || body?.code === 'quota' || body?.code === 'bad_request') throw new RunError(body.code, body.message ?? t('Não deu para rodar.'));
    return null;
  }
  return data ? remoteResult(data) : null;
}

const MAX_OUTPUT = 20_000;
export const RUN_TIMEOUT_MS = 3000;

type QuickJs = Awaited<ReturnType<typeof import('quickjs-emscripten-core').newQuickJSWASMModuleFromVariant>>;
let quickJs: Promise<QuickJs> | null = null;
function loadQuickJs(): Promise<QuickJs> {
  quickJs ??= (async () => {
    const [{ newQuickJSWASMModuleFromVariant }, variant] = await Promise.all([
      import('quickjs-emscripten-core'),
      import('@jitl/quickjs-singlefile-browser-release-sync').then((m) => m.default),
    ]);
    return newQuickJSWASMModuleFromVariant(variant);
  })();
  quickJs.catch(() => { quickJs = null; });
  return quickJs;
}

/** Roda JavaScript isolado: console.log/print vão para a saída; prompt() lê as linhas da entrada. */
export async function runJavaScript(code: string, input = '', timeoutMs = RUN_TIMEOUT_MS): Promise<RunResult> {
  const QuickJS = await loadQuickJs();
  const { shouldInterruptAfterDeadline } = await import('quickjs-emscripten-core');
  const runtime = QuickJS.newRuntime();
  runtime.setMemoryLimit(32 * 1024 * 1024);
  runtime.setMaxStackSize(512 * 1024);
  runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + timeoutMs));
  const vm = runtime.newContext();
  let out = '';
  const write = (s: string) => { if (out.length < MAX_OUTPUT) out += s; };
  const lines = input.replace(/\r\n/g, '\n').split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  try {
    const log = vm.newFunction('log', (...args) => {
      write(args.map((a) => { const v = vm.dump(a); return typeof v === 'string' ? v : formatValue(v); }).join(' ') + '\n');
    });
    const consoleObj = vm.newObject();
    for (const name of ['log', 'info', 'warn', 'error', 'debug']) vm.setProp(consoleObj, name, log);
    vm.setProp(vm.global, 'console', consoleObj);
    vm.setProp(vm.global, 'print', log);
    consoleObj.dispose();
    log.dispose();
    const prompt = vm.newFunction('prompt', (msg) => {
      const m = msg ? vm.dump(msg) : '';
      if (m) write(String(m));
      const line = lines.shift();
      if (m) write((line ?? '') + '\n');
      return line === undefined ? vm.null : vm.newString(line);
    });
    vm.setProp(vm.global, 'prompt', prompt);
    prompt.dispose();

    const result = vm.evalCode(code, 'programa.js');
    if (result.error) {
      const err = vm.dump(result.error) as { name?: string; message?: string } | string;
      result.error.dispose();
      return { output: trimOutput(out), error: errorText(err) };
    }
    result.value.dispose();
    // Promessas e setTimeout não existem aqui; roda o que ficou pendente (await, then).
    runtime.executePendingJobs();
    return { output: trimOutput(out) };
  } catch (e) {
    return { output: trimOutput(out), error: errorText(e as { message?: string }) };
  } finally {
    vm.dispose();
    runtime.dispose();
  }
}

function formatValue(v: unknown): string {
  if (v === undefined) return 'undefined';
  try { return JSON.stringify(v); } catch { return String(v); }
}

function trimOutput(s: string) {
  return s.length >= MAX_OUTPUT ? s.slice(0, MAX_OUTPUT) + '\n… ' + t('(saída cortada)') : s;
}

export function errorText(err: { name?: string; message?: string } | string | null | undefined): string {
  if (!err) return t('Erro desconhecido.');
  if (typeof err === 'string') return err;
  const msg = err.message ?? '';
  if (/interrupted/i.test(msg)) return t('O programa passou de {segundos} segundos e foi parado. Veja se algum laço não termina.', { segundos: RUN_TIMEOUT_MS / 1000 });
  if (/out of memory/i.test(msg)) return t('O programa usou memória demais e foi parado.');
  if (/stack overflow/i.test(msg)) return t('Recursão sem fim: a função chama a si mesma sem parar.');
  return err.name ? `${err.name}: ${msg}` : msg || t('Erro desconhecido.');
}

// ---------- IA ----------

const CODE_SYSTEM =
  'Você é um professor de programação paciente, para estudantes brasileiros do ensino médio e técnico. Responda em português do Brasil.';

function clip(s: string, n: number) { return s.length > n ? s.slice(0, n) + '\n…' : s; }

export function buildExerciseRequest(lang: CodeLang, lessonTitle: string, lessonText: string): AiRequest {
  return {
    system: CODE_SYSTEM,
    messages: [{
      role: 'user',
      content: [
        `Crie UM exercício curto de programação em ${codeLang(lang).label} sobre esta lição, para o aluno resolver escrevendo código.`,
        '- Diga o que o programa deve fazer e um exemplo de saída esperada.',
        '- Se o programa ler entrada, dê um exemplo de entrada.',
        '- Nível da lição, até 80 palavras, sem dar a resposta.',
        '- Markdown simples. Código só em blocos ```.',
        '',
        `LIÇÃO: ${lessonTitle}`,
        clip(lessonText, 4000),
      ].join('\n'),
    }],
    maxTokens: 500,
    temperature: 0.7,
  };
}

export function buildPredictRequest(lang: CodeLang, code: string, input: string): AiRequest {
  return {
    system: 'Você é um compilador e executor de programas. Responda só com o que o programa mostraria no terminal.',
    messages: [{
      role: 'user',
      content: [
        `Execute mentalmente este programa em ${codeLang(lang).label} e responda exatamente com a saída do terminal, sem comentários e sem blocos de código.`,
        '- Se não compilar ou der erro ao rodar, responda com ERRO: na primeira linha e depois a mensagem que o compilador ou o programa daria, em português.',
        lang === 'sql' ? '- Para SQL, mostre o resultado como tabela de texto simples.' : '',
        input.trim() ? `\nENTRADA (uma linha por leitura):\n${clip(input, 2000)}` : '\nO programa não recebe entrada.',
        '',
        'PROGRAMA:',
        clip(code, 8000),
      ].filter(Boolean).join('\n'),
    }],
    maxTokens: 900,
    temperature: 0,
  };
}

/** Saída prevista pela IA: tira cercas de código e separa o erro. */
export function parsePredicted(text: string): RunResult {
  let out = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim().replace(/^```[a-zA-Z+#]*\n?/, '').replace(/\n?```$/, '');
  out = out.replace(/\r\n/g, '\n');
  const m = /^ERRO:\s*([\s\S]*)$/i.exec(out.trim());
  if (m) return { output: '', error: m[1]!.trim() || t('Erro no programa.'), predicted: true, where: 'ia' };
  return { output: trimOutput(out), predicted: true, where: 'ia' };
}

export type ReviewVerdict = 'certo' | 'quase' | 'errado';

export function buildReviewRequest(opts: { lang: CodeLang; exercise: string; code: string; input: string; result: RunResult | null }): AiRequest {
  const { lang, exercise, code, input, result } = opts;
  const ran = result
    ? `${result.predicted ? 'SAÍDA PREVISTA (o código não rodou de verdade)' : 'SAÍDA REAL'}:\n${clip(result.output || '(nada)', 3000)}${result.error ? `\nERRO: ${result.error}` : ''}`
    : 'O código ainda não foi rodado.';
  return {
    system: CODE_SYSTEM,
    messages: [{
      role: 'user',
      content: [
        `Corrija o código em ${codeLang(lang).label} que o aluno escreveu.`,
        'Na PRIMEIRA linha responda só uma palavra: CERTO (resolve o exercício), QUASE (funciona em parte ou tem erro pequeno) ou ERRADO.',
        'Depois, em até 150 palavras: o que está bom, o que corrigir e uma dica. Aponte a linha do problema.',
        'Não reescreva o programa inteiro; mostre no máximo o trecho a mudar, em bloco ```.',
        '',
        exercise.trim() ? `EXERCÍCIO:\n${clip(exercise, 2000)}` : 'Não há exercício: avalie se o código está correto e bem escrito.',
        input.trim() ? `\nENTRADA USADA:\n${clip(input, 1000)}` : '',
        '',
        `CÓDIGO DO ALUNO:\n\`\`\`\n${clip(code, 8000)}\n\`\`\``,
        '',
        ran,
      ].join('\n'),
    }],
    maxTokens: 800,
    temperature: 0.2,
  };
}

export function parseReview(text: string): { verdict: ReviewVerdict; feedback: string } {
  const txt = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const m = /^\W*(CERTO|QUASE|ERRADO)\W*(?:\n|$)/i.exec(txt);
  if (!m) return { verdict: /\bcerto\b/i.test(txt.slice(0, 40)) ? 'certo' : 'quase', feedback: txt };
  return { verdict: m[1]!.toLowerCase() as ReviewVerdict, feedback: txt.slice(m[0].length).trim() };
}

export async function makeExercise(router: AiRouter, lang: CodeLang, lessonTitle: string, lessonText: string): Promise<string> {
  const r = await router.chat('tutor', inUserLang(buildExerciseRequest(lang, lessonTitle, lessonText)));
  return r.text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

export async function runCode(router: AiRouter, lang: CodeLang, code: string, input: string): Promise<RunResult> {
  if (codeLang(lang).runsHere) return { ...(await runJavaScript(code, input)), where: 'app' };
  const remote = await runRemote(lang, code, input).catch((e) => { if (e instanceof RunError) throw e; return null; });
  if (remote) return remote;
  const r = await router.chat('tutor', inUserLang(buildPredictRequest(lang, code, input), 'A saída do programa é a que ele imprime, sem traduzir; só a mensagem depois de ERRO: vai nesse idioma.'));
  return parsePredicted(r.text);
}

export async function reviewCode(router: AiRouter, opts: Parameters<typeof buildReviewRequest>[0]) {
  const r = await router.chat('tutor', inUserLang(buildReviewRequest(opts), 'A primeira linha continua sendo só CERTO, QUASE ou ERRADO, em português.'));
  return parseReview(r.text);
}
