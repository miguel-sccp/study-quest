import { t, tk } from './i18n';

/**
 * Falas do gatinho do Início (balãozinho): um gato fofo e meio vilão. São 20 falas fixas escolhidas pelo
 * Miguel (26/12); antes eram frases geradas pela IA. Traduções em locales/en.json e es.json.
 */
export const FIXED_CAT_PHRASES = [
  tk('Você achou que ia pular a lição hoje? Que fofo.'),
  tk('Você ia estudar hoje de qualquer jeito. Eu só adiantei.'),
  tk('Fecha esse outro app. Eu tô vendo.'),
  tk('Sua ofensiva está segura. Por enquanto.'),
  tk('Sorte não existe. Existe eu e a revisão.'),
  tk('Eu sou fofo. Isso é parte do plano.'),
  tk('Cada acerto me deixa mais poderoso. Digo, orgulhoso.'),
  tk('Eu não julgo seus erros. Eu coleciono.'),
  tk('Você abriu o app. Eu venci de novo.'),
  tk('O topo do ranking tem uma vista linda. Eu já fui lá olhar.'),
  tk('Mais uma? Eu sabia que você ia dizer sim.'),
  tk('Você melhorou tanto. Meu plano está funcionando.'),
  tk('Respira. A questão não morde. Eu talvez.'),
  tk('Faz a lição que eu prometo não derrubar nada da mesa.'),
  tk('O ENEM não sabe com quem está mexendo.'),
  tk('Ninguém precisa saber que você gosta de estudar. Fica entre nós.'),
  tk('Volta amanhã. Eu vou estar aqui. Sempre estou.'),
  tk('Eu sei a resposta. Mas é mais divertido ver você descobrir.'),
  tk('Você terminou! Eu nunca duvidei. Quase nunca.'),
  tk('Estudar comigo é inevitável. Melhor aproveitar.'),
];

/** Uma fala sorteada, já no idioma do aluno, sem repetir a última. */
export function randomCatPhrase(last?: string, rand = Math.random): string {
  const pool = FIXED_CAT_PHRASES.map((p) => t(p));
  const options = pool.length > 1 ? pool.filter((p) => p !== last) : pool;
  return options[Math.min(options.length - 1, Math.floor(rand() * options.length))] ?? pool[0]!;
}
