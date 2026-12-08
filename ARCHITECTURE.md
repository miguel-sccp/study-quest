# Arquitetura

Monorepo pnpm, TypeScript estrito. A regra principal: **toda a lógica de aprendizagem é TypeScript puro em `packages/core`**, testável sem interface, sem banco real e sem rede.

```
packages/core     domínio, motor pedagógico, planejador, armazenamento, serviços, IA (sem I/O)
packages/ingest   detecção e extração de arquivos, estrutura do material, rascunho → trilha
apps/desktop      interface React (Vite) + shell Tauri 2 (Rust) em src-tauri/
```

## packages/core

| Pasta | Conteúdo |
|---|---|
| `domain/types.ts` | Tipos: Subject, Material, Track, Unit, Concept, Lesson (seções com flag `external`), Question (9 tipos), Answer, Attempt, ConceptState, XP… |
| `engine/grading.ts` | Correção determinística de todos os tipos. Números em pt-BR (vírgula, milhar, frações, `×10^`, %, unidades), texto sem acento/artigo com tolerância a erro de digitação (nunca em números). |
| `engine/mastery.ts` | Domínio por conceito (BKT). O "chute" sobe para questões já vistas e com dica, para separar familiaridade de domínio. Metas: familiar 0,6 · proficiente 0,8 (≥ 2 acertos distintos) · domínio 0,95 (≥ 3). |
| `engine/srs.ts` | Revisão espaçada por conceito (estilo FSRS): R = (1 + t/9S)⁻¹; repetições no mesmo dia não inflam a estabilidade. |
| `engine/session.ts` | Sessão adaptativa: após um erro, o conceito volta 2+ posições depois por **outra** questão (mesmo grupo de variantes), não a mesma. |
| `engine/xp.ts`, `achievements.ts` | XP sem farm (refazer em < 24 h não pontua), níveis, sequência; conquistas por resultados. |
| `engine/progression.ts` | Desbloqueio por desempenho (aprovação 70 %, desafio final 80 %, chefe liberado com domínio ≥ 0,6). |
| `planner/planner.ts` | Plano de estudos (ver abaixo). |
| `storage/` | `SqlDriver` (execute/select/batch atômico), migrações, `Repo` (todo o SQL), backup JSON. |
| `services/study.ts` | Orquestra resposta → correção → domínio → revisão → XP numa transação. |
| `ai/` | Tipos neutros de provedor, `AiRouter` (prioridade, fallback, orçamento, log de uso), prompts e **validação** do conteúdo gerado. |

### Planejador
Entrada: unidades com dificuldade, importância, minutos estimados e domínio atual; configuração (prazo ou duração, dias da semana, minutos por dia ou por dia da semana, sessões curtas/longas, nível, meta).

1. Carga por unidade = estimativa × fatores (nível, dificuldade, importância, domínio atual, meta) + prática + reforço + desafio final + revisões (+1, +3, +7 dias).
2. Conteúdo novo é distribuído de forma dinâmica (ritmo uniforme sobre a capacidade restante), deixando uma janela de consolidação no fim (revisão geral + simulado) e 10 % de folga.
3. Se não couber: compressão pelos itens de menor importância e mensagens de inviabilidade com sugestões calculadas (mais minutos, prazo maior, mais dias, meta menor). Nunca gera dias acima da capacidade.
4. Previsão de conclusão = o mais tardio entre o ritmo real dos últimos dias e a última revisão espaçada pendente.

### Conteúdo gerado por IA
`buildLessonRequest` envia só o texto da lição (limite 14 000 caracteres) e pede JSON. `parseGeneratedLesson` descarta o que não valida: seções de tipo desconhecido, páginas fora do intervalo da lição, HTML/links, e **qualquer questão cuja resposta declarada não seja aceita pelo próprio corretor**. Conteúdo fora do material vem com `external: true` e aparece marcado na lição. O texto original do material é mantido ao fim da lição.

## packages/ingest
- `detect.ts`: tipo pelo conteúdo (assinatura), não pela extensão; recusa executáveis e `.doc` antigo; limite de 150 MB; SHA-256 para detectar duplicatas.
- `extract/`: PDF via pdf.js (`isEvalSupported: false`), páginas com pouco texto vão para OCR; DOCX/PPTX lidos do XML (estilos de título, quebras de página, notas). OCR plugável (`OcrEngine`).
- `structure.ts`: remove cabeçalhos/rodapés repetidos, detecta títulos (tamanho de fonte, numeração, "Capítulo N", caixa alta, negrito), definições, fórmulas e exemplos; estima dificuldade e tempo.
- `to-track.ts`: rascunho revisado → trilha. Lições começam com o texto do material (`needs_content`) e exercícios de lacuna criados das definições — funcionam sem IA.

## apps/desktop
- React 19, react-router (HashRouter), TanStack Query, Tailwind 4. Markdown com KaTeX; HTML, links e imagens desativados.
- `platform/`: escolhe o driver de dados. **Tauri**: comandos `db_*` em Rust. **Navegador** (desenvolvimento/testes): sql.js com a imagem do banco no IndexedDB, gravada numa única transação ~50 ms após cada ação, com cópia anterior e verificação de integridade.
- OCR (tesseract.js + `por.traineddata`) e fontes do pdf.js vêm empacotados em `public/vendor` (copiados por `scripts/copy-assets.mjs`): nada é baixado em tempo de execução.
- Tempo de estudo conta só com a janela visível e interação nos últimos 90 s.
- CSP restrita (`connect-src` só IPC/self): a interface não acessa a internet.

### src-tauri (Rust)
- `db.rs`: rusqlite (WAL, foreign keys) em `app_data_dir/study-quest.sqlite`. Na abertura, `quick_check`; se falhar, o arquivo é guardado à parte e a última cópia automática é restaurada (o app avisa). Cópia diária verificada via `VACUUM INTO` em `backups/` (mantém 10).
- `ai.rs`: chave + endereço guardados juntos no cofre do sistema (`keyring`); a chamada HTTP sai do Rust, então a chave nunca vai para a WebView. Endereço só `https://` (ou `http://localhost` para servidores locais); mensagens de erro do provedor passam por redação da chave. Groq usa endereço fixo. Ollama e LM Studio (locais) dispensam chave: sem chave guardada, o endereço vem das configurações e só pode ser `https://` ou `localhost`, e nenhuma credencial é enviada; o tempo limite é maior (modelos em CPU) e o LM Studio não recebe `response_format`, que ele rejeita.
- Permissões da janela: só `core:default` (sem plugins de arquivo, shell ou rede).

## Dados
Tabelas: meta, profile, subject, material, material_page, track, unit, concept, lesson, question, attempt, concept_state, lesson_progress, xp_event, achievement, study_session, study_plan, plan_item_done, exam, mock_exam, ai_provider (sem chaves), ai_usage. Colunas `*_json` para estruturas. Migrações versionadas em `storage/schema.ts`.

## Ambiente do professor (futuro)
Não implementado. O modelo já separa `origin` do conteúdo (`material`, `ai`, `manual`, `builtin`, `heuristic`) e trilhas são autocontidas (exportáveis), o que permite no futuro trilhas publicadas por professores sem mudar o motor.
