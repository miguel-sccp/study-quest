# Changelog

## Não lançado
### Adicionado
- Provedores de IA Groq (chave gratuita, endereço fixo), Ollama e LM Studio (locais, chave opcional, sem custo e sem enviar o material para a internet).
- Lista de modelos buscada direto do provedor ao cadastrar/editar, com o mais forte marcado como ★ recomendado; ainda é possível digitar qualquer outro.

### Corrigido
- Groq: o modelo padrão (`llama-3.3-70b-versatile`) foi desativado pela Groq; o padrão passa a ser `openai/gpt-oss-120b`, e um modelo que não existe mais é apontado com a instrução para escolher outro da lista.
- Ollama: a geração de lições falhava porque o contexto padrão do Ollama (4 mil tokens) cortava o pedido e a resposta. Agora a chamada usa a API nativa do Ollama com contexto dimensionado para o pedido (até 32 mil tokens) e modo JSON; respostas cortadas e falhas de conexão mostram a causa real.
- Ollama/LM Studio lentos: com modelo local, a lição pedida é mais curta (4 a 6 questões, até 3 mil tokens de resposta), o modelo fica carregado na memória por 30 min entre lições e o recomendado é o maior modelo de até ~8B (os maiores levam muitos minutos por lição num PC comum).
- Em modo de desenvolvimento, o banco nativo era aberto duas vezes ao mesmo tempo e a primeira migração podia falhar ("table … already exists"); agora é aberto uma única vez.

## 0.1.0 — 2026-12-08
Primeira versão funcional.

### Adicionado
- Núcleo (`packages/core`): correção determinística de 9 tipos de questão com números em pt-BR e tolerância a erros de digitação; domínio por conceito (BKT) e revisão espaçada; sessão adaptativa; XP sem farm, níveis, sequência e conquistas; planejador por dificuldade/importância com mensagens de inviabilidade e sugestões.
- Armazenamento: SQLite com migrações, repositório, backup/restauração em JSON.
- Importação (`packages/ingest`): PDF (texto + OCR local), DOCX, PPTX com notas, TXT/MD; detecção de capítulos, definições e fórmulas com página; exercícios de lacuna sem IA.
- App: onboarding, painel, biblioteca, assistente de importação com revisão da estrutura, trilha, lições e exercícios com feedback e tutor, prática e revisão, plano de estudos, provas e simulados, conquistas, configurações.
- IA opcional e multi-provedor (OpenAI/compatível, Anthropic, Gemini): fallback, limite mensal, registro de custos, geração validada de lições, explicação de erros.
- Shell Tauri: SQLite nativo com verificação de integridade, restauração automática e cópias diárias; chaves de API no cofre do sistema; chamadas de IA feitas no Rust.
- CI: typecheck, testes (Vitest, Rust), E2E (Playwright) e instaladores Windows/Linux.

### Corrigido durante o desenvolvimento
- Gravação no navegador podia perder a última ação ao recarregar a página logo em seguida.
- Assistente de importação podia reaparecer com a importação anterior ao voltar rapidamente para a tela.
- Previsão de conclusão no painel ignorava o espaçamento das revisões.
