# Study Quest

O Study Quest transforma o material de estudo do aluno (PDF, Word, PowerPoint, anotações e páginas escaneadas) em trilhas de aprendizagem com cara de jogo. Tem exercícios corrigidos na hora, revisão espaçada, plano de estudos com prazo, simulados do Enem e IA que monta as lições.

> **Situação atual:** beta pública (versão 0.1.19). O lançamento oficial será a **1.0.0**, ainda sem data. O Premium está em teste e não cobra nada.

- **Site e downloads:** https://miguel-sccp.github.io/study-quest-releases/
- **Versão web (sem instalar):** https://miguel-sccp.github.io/study-quest-releases/app/

---

## Por que o Study Quest existe

Estudar sozinho pelo próprio material costuma ser desorganizado. O aluno lê a apostila, não sabe o que já domina, esquece o que viu na semana passada e chega na prova sem ter treinado. O Study Quest pega o material que o aluno já tem e transforma em:

- um caminho com etapas, que só avança quando o aluno mostra que aprendeu;
- questões corrigidas na hora, com o porquê do erro;
- revisões que voltam no momento certo, antes de o conteúdo ser esquecido;
- um plano que diz quanto estudar por dia para chegar à prova a tempo;
- XP, níveis, ofensiva e conquistas, para estudar ficar parecido com jogar.

## O que ele já faz

- **Importação de material:** PDF com texto, PDF escaneado e fotos (OCR em português, feito no aparelho), Word, PowerPoint (com as notas), TXT e Markdown. O app acha capítulos, definições e fórmulas, e o aluno revisa a estrutura antes de estudar.
- **Trilhas e lições:** unidades, lições e um desafio final por unidade. A lição aparece um passo por vez, com cartões de fórmula, exemplos resolvidos passo a passo e perguntas rápidas.
- **Exercícios de 9 tipos:** múltipla escolha, verdadeiro ou falso, lacunas, resposta curta, numérico (aceita vírgula, fração e unidade), ordenação, associação, encontre o erro e dissertativa.
- **Aprendizagem adaptativa:** o app mede o domínio de cada conceito e traz de volta o que o aluno errou, por outra questão.
- **Plano de estudos:** com prazo, dias e minutos livres. Avisa quando a meta não cabe no tempo e sugere ajustes.
- **Simulados e Enem:** simulado com cronômetro e relatório por conteúdo, modo "Provas reais" com questões oficiais do Enem e gabarito do Inep, e redação do Enem com os temas que já caíram (1998 a 2026), palpites e correção por competência (0 a 1000) feita por IA.
- **IA pronta:** a "IA do Study Quest" já vem ligada, sem o aluno precisar de chave. Quem quiser também pode usar a própria IA (Groq, OpenAI, Anthropic, Gemini, Ollama ou LM Studio).
- **Conta e progresso na nuvem:** login obrigatório, e o progresso vai junto para qualquer aparelho. Se dois aparelhos mudarem ao mesmo tempo, o aluno escolhe qual fica.
- **Perfil e comunidade:** avatar, foto de perfil com moderação por IA, molduras, ranking de XP nacional e por estado (opcional, com apelido) e saudações especiais.
- **Premium (em teste):** molduras e avatares extras, com um checkout de teste que não cobra.
- **Atualização automática:** o app se atualiza sozinho no Windows, Linux, Mac e Android.

## Plataformas

| Plataforma | Como instalar |
|---|---|
| Windows | Instalador `.exe` |
| Linux | `.AppImage` |
| macOS | `.dmg` universal (chip Apple e Intel). Na primeira vez, abra com clique direito → Abrir. |
| Android | `.apk`, com atualização pelo próprio app |
| Navegador | Versão web, que também pode ser instalada na tela de início do celular |

Os botões do site baixam sempre a versão mais nova.

## Tecnologias

- **App:** [Tauri 2](https://tauri.app/) (núcleo em Rust) com interface em React, Vite e Tailwind CSS. A mesma interface roda no desktop, no Android e no navegador.
- **Núcleo de estudo:** TypeScript (`packages/core`), com o motor de correção, domínio por conceito, revisão espaçada, XP e o banco SQLite (nativo no desktop, sql.js no navegador).
- **Importação:** `packages/ingest`, que lê PDF, DOCX e PPTX e faz OCR local.
- **Servidor:** [Supabase](https://supabase.com/) (contas, banco Postgres com regras de acesso por linha e funções em Deno). As funções cuidam da IA pronta, da moderação de fotos e do Premium.
- **IA:** Groq no servidor, para a IA pronta e para a moderação de fotos.
- **Publicação:** GitHub Actions gera os instaladores e publica no repositório público de versões e no GitHub Pages.
- **Ferramentas:** Node e pnpm (monorepo), Vitest, Playwright e testes em Rust.

## Estrutura do repositório

```
apps/desktop      app (Tauri + React), também usado no Android e na web
apps/site         site com os botões de download e a página do Premium
packages/core     núcleo de estudo, banco e IA
packages/ingest   importação de arquivos e OCR
supabase/         banco (migrações) e funções do servidor
docs/             documentos de apoio (ex.: questões reais)
```

## Rodando no computador

Requisitos: Node 22+, pnpm 10 e Rust estável. No Linux, as dependências do Tauri (`libwebkit2gtk-4.1-dev`, `librsvg2-dev`, `libdbus-1-dev`, `patchelf`).

```bash
pnpm install
pnpm tauri dev          # app de desktop
pnpm dev                # só a interface, no navegador
pnpm tauri build        # instaladores
```

## Testes

```bash
pnpm typecheck
pnpm test
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
pnpm --filter @sq/desktop e2e
```

## Privacidade e segurança

- O material importado e o texto dos PDFs ficam só no aparelho. Só o progresso de estudo vai para a conta.
- Cada pessoa só lê e grava o próprio progresso (regras de acesso por linha no banco).
- Chaves de IA ficam no cofre do sistema ou no servidor, nunca no app, no banco ou nos backups.
- No checkout de teste, os dados de cartão e CPF não saem do aparelho.

---

## Trajetória

A história do Study Quest, versão por versão, contada a partir do histórico do repositório. Datas no horário de Brasília.

### 08/12/2026: o começo (0.1.0)

O repositório nasceu no dia 8 de dezembro, e no mesmo dia saiu a primeira versão que funcionava de ponta a ponta. A ideia era um app de desktop que funcionasse sem internet e que transformasse o material do próprio aluno em trilhas.

- Núcleo pedagógico: correção de 9 tipos de questão, domínio por conceito, revisão espaçada, sessão adaptativa, XP sem "farm", níveis e conquistas.
- Plano de estudos que avisa quando a meta não cabe no tempo.
- Importação de PDF, Word, PowerPoint e TXT, com OCR local.
- IA opcional e de vários provedores, com limite de gastos.
- App em Tauri (Windows e Linux), banco SQLite com cópias diárias e testes automáticos.

### 08 e 09/12: preparação para publicar

Antes da primeira versão pública vieram as peças para o app chegar nas pessoas: atualização automática, visual novo (tema claro e escuro, lição um passo por vez), turmas e a base do Android, e a IA pronta, que dispensa o aluno de criar uma chave. As primeiras tentativas de publicar pelo GitHub Actions falharam e foram corrigidas, por isso as versões públicas começam na 0.1.7.

### 09/12, noite: as primeiras versões públicas (0.1.7 a 0.1.12)

Seis versões saíram em menos de uma hora, cada uma corrigindo ou melhorando um ponto que apareceu nos testes.

- **0.1.7:** primeira versão publicada, já com tudo acima e correções no uso do Groq.
- **0.1.8:** "Estudar um tema": o aluno digita um assunto e a IA monta a trilha, sem precisar de arquivo.
- **0.1.9:** ícone novo (a maçã).
- **0.1.10:** número de versão automático em cada publicação.
- **0.1.11:** lições da IA com conteúdo mínimo garantido e nova tentativa quando a resposta vem incompleta.
- **0.1.12:** o Android passa a se atualizar pelo próprio app.

### 10/12, manhã: site, web e Enem (0.1.13 a 0.1.15)

- **0.1.13:** site com a página do Premium e o plano de assinatura.
- **0.1.14:** versão web (o app no navegador, sem instalar) e botões de download no site.
- **0.1.15:** redação e simulado no estilo do Enem, botão para ouvir a lição e versão de Mac universal.

Em 14/12, o jeito de publicar foi ajustado para gastar menos minutos do GitHub Actions: as versões passaram a sair só quando pedidas, e não a cada mudança.

### 19/12: Mac, Premium e perfil (0.1.16 e 0.1.17)

- **0.1.16:** correções para o macOS e o Premium em teste: checkout de teste que não cobra, avatares, foto de perfil moderada por IA (com denúncias para o moderador), molduras e ranking de XP nacional e por estado.
- **0.1.17:** login obrigatório (a sessão fica salva e o app abre direto, mesmo sem internet) e a bandeira do cartão no checkout de teste. O Android ganhou a assinatura oficial e voltou a sair junto.

### 19/12, noite: progresso na conta e Enem de verdade (0.1.18)

- Progresso salvo na conta, que acompanha o aluno em qualquer aparelho.
- Modo "Provas reais", com 20 questões do Enem 2023 copiadas do caderno oficial do Inep, com o gabarito oficial.
- Redação: escolha entre os temas do Enem de 1998 a 2026, palpites ou tema livre, com correção por competência.
- Saudações especiais para o dono, moderadores, testadores e quem tem conta desde antes da 1.0.0.

### 19/12, noite: correção do login (0.1.19)

Ao entrar com a conta num aparelho novo, o app pedia o nome de novo, como se fosse outra pessoa. Agora ele espera trazer o progresso da conta e usa o nome dela.

### Depois da 0.1.19 (só no site)

- A versão web pode ser instalada na tela de início do celular, com ícone próprio e em tela cheia.
- Os botões de download do site baixam o arquivo direto, inclusive o `.apk` do Android.

---

## O que vem a seguir

### 0.1.20 (em andamento)

- Ofensiva de estudo 🔥 com 3 dias de tolerância antes de zerar, e meta mensal de horas.
- Revisão dos erros: questões erradas voltam depois de alguns dias até o aluno acertar.
- Relatório do mês, com a matéria em que o aluno mais erra.
- Moldura exclusiva do dono, com coroa.
- Bloqueio de nomes ofensivos no cadastro (apelidos continuam aceitos).
- Número e data da versão web nas Configurações.
- Em preparação: IA que gera a lição e as questões juntas e revisa as contas antes de mostrar, amigos e desafios semanais, entrar com nome de usuário e redação por foto.

### 0.1.21: versão de professor (em breve)

- O professor cria uma turma, e os alunos entram com um código.
- Ele vê quem está estudando e em qual matéria a turma mais erra.
- Ele pode passar um simulado para a turma toda.
- Quem paga é o professor ou a escola, e o aluno da turma usa de graça. O Premium continua separado, para quem quiser.
- O professor ganha uma moldura exclusiva.

O primeiro teste com uma turma está previsto para o começo do ano que vem, pela versão web.

### 1.0.0: lançamento oficial

Sem data ainda. Quem criar a conta antes da 1.0.0 vai ganhar a saudação "desde o início" e a moldura explosiva. O Study Quest também será apresentado no prêmio do Senac.

---

Documentação técnica: [ARCHITECTURE.md](ARCHITECTURE.md) · Histórico detalhado: [CHANGELOG.md](CHANGELOG.md) · Premium: [PREMIUM.md](PREMIUM.md) · Questões reais: [docs/QUESTOES-REAIS.md](docs/QUESTOES-REAIS.md)
