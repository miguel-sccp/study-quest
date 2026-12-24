import { tk } from '../lib/i18n';

/**
 * Frases que vêm de @sq/core (fora de src/, o extrator não lê o core) e aparecem na tela.
 * Ficam marcadas aqui para entrar nos dicionários; na tela, a página chama t(texto do core).
 * Mantenha igual ao texto do core: se lá mudar, mude aqui também.
 */
export const CORE_KEYS = [
  // masteryLabel()
  tk('novo'), tk('aprendendo'), tk('familiar'), tk('proficiente'), tk('dominado'),
  tk('Novo'), tk('Aprendendo'), tk('Familiar'), tk('Proficiente'), tk('Dominado'),
  // TOPIC_LEVEL_LABEL
  tk('iniciante'), tk('básico'), tk('intermediário'), tk('avançado'), tk('super avançado'),
  // ACHIEVEMENTS
  tk('Primeiro passo'), tk('Conclua sua primeira lição.'),
  tk('Ritmo de estudo'), tk('Conclua 25 lições.'),
  tk('Chefe derrotado'), tk('Vença um desafio final de unidade.'),
  tk('Unidade completa'), tk('Conclua todas as etapas de uma unidade.'),
  tk('Trilha concluída'), tk('Conclua todas as unidades de uma trilha.'),
  tk('Base sólida'), tk('Domine 10 conceitos (acertos consistentes em formas diferentes).'),
  tk('Repertório'), tk('Domine 50 conceitos.'),
  tk('Volta por cima'), tk('Recupere 5 conceitos que você tinha esquecido.'),
  tk('Memória afiada'), tk('Acerte 50 questões em revisões espaçadas.'),
  tk('Meta batida'), tk('Atinja a meta de acertos em um simulado.'),
  tk('Uma semana firme'), tk('Cumpra a meta diária 7 dias seguidos.'),
  tk('Hábito formado'), tk('Cumpra a meta diária 30 dias seguidos.'),
  // AI_ERROR_TEXT
  tk('Nenhum provedor de IA ativo. Configure um em Configurações → Inteligência artificial.'),
  tk('Sua própria IA (chave de API, Ollama, LM Studio) só funciona no app baixado. No navegador, use a IA do Study Quest.'),
  tk('A chave de API deste provedor não foi encontrada. Cadastre-a novamente.'),
  tk('O provedor recusou a chave de API (inválida ou sem permissão).'),
  tk('Limite de uso do provedor atingido. Tente mais tarde.'),
  tk('O provedor está com instabilidade.'),
  tk('Sem conexão com o provedor de IA.'),
  tk('O provedor demorou demais para responder.'),
  tk('O provedor recusou a solicitação (verifique o nome do modelo).'),
  tk('A resposta da IA veio em formato inválido.'),
  tk('Limite mensal de gastos com IA atingido.'),
  tk('Entre na sua conta (menu Turmas) para usar a IA do Study Quest.'),
  tk('Você chegou ao limite de uso de hoje da IA do Study Quest. Amanhã libera de novo.'),
  tk('Usar sua própria IA (chave de API, Ollama, LM Studio) é um recurso do Premium. Ative a IA do Study Quest ou assine o Premium em Configurações.'),
];
