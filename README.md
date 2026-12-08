# Study Quest

Aplicativo de desktop que transforma os materiais do estudante (PDF, Word, PowerPoint, anotações, páginas escaneadas) em trilhas de aprendizagem gamificadas, com exercícios corrigidos na hora, revisão espaçada, plano de estudos com prazo e simulados.

Funciona **offline**: tudo fica salvo no computador. A IA é **opcional** — gera explicações e exercícios a partir do texto do material e explica erros, mas o app funciona completamente sem ela.

## O que já faz

- **Importação**: PDF com texto, PDF escaneado e imagens (OCR em português, local), DOCX, PPTX (com notas do apresentador), TXT/MD. Detecta capítulos, tópicos, definições e fórmulas, com referência de página. O estudante revisa a estrutura (renomear, reordenar, juntar, excluir) antes de criar a trilha.
- **Trilhas**: unidades → lições → desafio final por unidade; desbloqueio por desempenho, não por cliques.
- **Exercícios** (9 tipos): múltipla escolha, verdadeiro/falso, lacunas, resposta curta, numérico (vírgula decimal, frações, notação científica, unidades), ordenação, associação, encontre o erro, dissertativa (autoavaliação). Feedback com o porquê, dicas e nova tentativa; o conceito errado volta depois por outra questão.
- **Aprendizagem adaptativa**: domínio por conceito (BKT) que distingue familiaridade de domínio real; revisão espaçada por conceito.
- **Plano de estudos**: prazo, dias e minutos disponíveis, nível atual e meta de domínio. Distribui por dificuldade e importância, reserva revisões e simulado, avisa quando a meta é inviável e sugere ajustes; reorganiza a partir de hoje.
- **Provas e simulados** com cronômetro, correção ao final, análise por conteúdo e histórico.
- **Gamificação** que premia aprendizagem: XP sem "farm", níveis, sequência de dias com meta cumprida, conquistas por resultados.
- **IA multi-provedor** (OpenAI ou compatível, Anthropic, Gemini, Groq e modelos locais via Ollama ou LM Studio) com fallback, limite mensal e registro de custos. Chaves no cofre de senhas do sistema.
- **Backup**: cópias automáticas diárias do banco (desktop) e exportação/restauração em arquivo.

## Rodando

Requisitos: Node 22+, pnpm 10, Rust estável. No Linux, as dependências do Tauri (`libwebkit2gtk-4.1-dev`, `librsvg2-dev`, `libdbus-1-dev`, `patchelf`).

```bash
pnpm install
pnpm tauri dev          # aplicativo de desktop
pnpm dev                # só a interface no navegador (sem IA; dados no IndexedDB)
pnpm tauri build        # instaladores (Windows: .exe/.msi; Linux: .deb/.AppImage)
```

O instalador de Windows também é gerado pela CI (GitHub Actions → artefato `study-quest-Windows`).

## Testes

```bash
pnpm typecheck
pnpm test                                             # núcleo, importação e app (Vitest)
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
pnpm --filter @sq/desktop e2e                         # fluxo completo no navegador (Playwright)
```

Em ambientes com Chromium pré-instalado: `SQ_CHROMIUM=/caminho/do/chrome pnpm --filter @sq/desktop e2e`.

## Privacidade e segurança

- Sem conta, sem servidor, sem telemetria. Materiais e progresso ficam no computador.
- Leitura de arquivos e OCR são locais. Arquivos importados são validados pelo conteúdo (não pela extensão) e nunca executados.
- Trechos de material só saem do computador quando o estudante pede uma geração ou explicação com IA; o app mostra antes o que será enviado e para qual provedor.
- Chaves de API ficam no cofre do sistema (Windows Credential Manager, Keychain, Secret Service), presas ao endereço para o qual foram cadastradas; nunca chegam à interface, ao banco, a backups ou a logs.

Documentação técnica: [ARCHITECTURE.md](ARCHITECTURE.md) · Próximos passos: [ROADMAP.md](ROADMAP.md) · Histórico: [CHANGELOG.md](CHANGELOG.md)
