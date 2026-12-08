# Changelog

## Não lançado
### Adicionado
- Provedores de IA Groq (chave gratuita, endereço fixo), Ollama e LM Studio (locais, chave opcional, sem custo e sem enviar o material para a internet).

### Corrigido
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
