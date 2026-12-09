# Roadmap

Ordem de prioridade combinada: estrutura → persistência → importação → organização → trilhas → lições → exercícios → correção/feedback → progresso → gamificação → simulados → IA → cronograma → acabamento.

## Feito (v0.1)
- [x] Núcleo pedagógico: correção de 9 tipos, domínio por conceito, revisão espaçada, sessão adaptativa, desbloqueio por desempenho
- [x] SQLite com migrações, backup/restauração (JSON) e cópias automáticas diárias (desktop)
- [x] Importação PDF/DOCX/PPTX/TXT/MD + OCR local; revisão da estrutura antes de estudar
- [x] Trilhas, lições, desafio final por unidade, prática e revisão
- [x] Plano de estudos com viabilidade, sugestões e replanejamento; painel com metas do dia
- [x] Provas e simulados com relatório por conteúdo
- [x] XP, níveis, sequência, conquistas
- [x] IA multi-provedor (OpenAI/compatível, Anthropic, Gemini, Groq, Ollama e LM Studio locais) com fallback, limite mensal e custos; geração de lições validada; tutor
- [x] Shell Tauri (Windows/Linux) e CI com instaladores

## Próximos
- [ ] Testar o instalador de Windows em uma máquina real (a CI gera o `.exe`/`.msi`; ainda não foi executado em Windows)
- [ ] Gerar com IA todas as lições de uma unidade/trilha de uma vez (fila com progresso e estimativa de custo antes de enviar)
- [ ] Correção de questões dissertativas por IA (hoje: autoavaliação com resposta modelo e critérios)
- [ ] Editor manual de questões e seções (corrigir ou complementar o que foi gerado/importado)
- [ ] Prova diagnóstica inicial (contexto `placement`) para calibrar o domínio antes do plano
- [ ] Flashcards a partir dos conceitos
- [ ] Matérias prontas (conteúdo embutido, `origin: builtin`)
- [ ] Restaurar uma cópia automática diretamente pela interface (hoje: exportação/restauração em JSON)
- [ ] Importar imagens soltas em lote (várias fotos de páginas numa trilha)
- [ ] Assinatura de código do instalador Windows

## Futuro (não iniciar sem conversar)
- Ambiente do professor: publicar trilhas, acompanhar turma. Exige contas e servidor — mudança de escopo e de privacidade (proteção de menores).
- Sincronização entre dispositivos.
