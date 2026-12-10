<p align="center">
  <img src="apps/desktop/src-tauri/icons/128x128.png" width="96" alt="Logo do Study Quest" />
</p>

<h1 align="center">Study Quest</h1>

<p align="center">
  Transforma o material do estudante (ou só um tema) em trilhas de estudo com lições, exercícios corrigidos na hora, revisão e metas.<br/>
  <b>Windows · Linux · Android · Navegador</b>
</p>

<p align="center">
  <a href="https://miguel-sccp.github.io/study-quest-releases/"><b>Site e downloads</b></a> ·
  <a href="https://miguel-sccp.github.io/study-quest-releases/app/">Usar no navegador</a> ·
  <a href="https://github.com/miguel-sccp/study-quest-releases/releases">Versões</a>
</p>

---

## Por que existe

Estudar sozinho é difícil por dois motivos: o material vem bagunçado (PDF, slides, foto do caderno) e ninguém diz o que estudar hoje. O Study Quest resolve os dois. Ele organiza o conteúdo em uma trilha, com lições curtas e exercícios, e monta um plano até a data da prova. A IA explica e cria exercícios, mas o app continua funcionando sem ela.

## Prints

| Estudar um tema | Trilha montada pela IA |
| --- | --- |
| ![Tela "Estudar um tema"](docs/prints/estudar-um-tema.png) | ![Trilha de equações do 2º grau](docs/prints/trilha.png) |

| Exemplo resolvido passo a passo | Fórmula explicada (tema escuro) |
| --- | --- |
| ![Lição com exemplo resolvido](docs/prints/licao-passo-a-passo.png) | ![Lição com fórmula](docs/prints/licao-formula-escuro.png) |

## O que o app faz

- **Três jeitos de começar**: importar material próprio (PDF, PDF escaneado com OCR, Word, PowerPoint, imagens, texto), entrar numa turma com um código, ou só digitar um tema e deixar a IA montar a trilha.
- **Lições em passos**: explicação, fórmula com cada símbolo explicado, exemplo resolvido passo a passo e pergunta rápida no meio. Fórmulas renderizadas com KaTeX.
- **9 tipos de exercício** com correção na hora e explicação do erro: múltipla escolha, verdadeiro/falso, lacunas, resposta curta, numérico (aceita vírgula, frações e unidades), ordenação, associação, encontre o erro e dissertativa.
- **Aprendizagem adaptativa**: mede o domínio de cada conceito e traz de volta o que você errou, com revisão espaçada.
- **Plano de estudos com prazo**: você diz a data da prova e quanto tempo tem por dia; o app distribui as lições, reserva revisões e avisa quando a meta não cabe no prazo.
- **Provas e simulados** com cronômetro e análise por conteúdo.
- **Turmas**: qualquer pessoa cria uma turma, compartilha o código e os alunos acessam o mesmo material.
- **Gamificação que premia aprender**: XP, níveis, sequência de dias e conquistas por resultado, sem dar ponto por clique.
- **IA pronta**: o aluno não precisa configurar nada. No Premium também dá para usar a própria chave (OpenAI, Anthropic, Gemini, Groq) ou um modelo local (Ollama, LM Studio).
- **Tema claro e escuro**, atualização automática no desktop e backup do banco.

## Como foi construído

```
apps/desktop      App (React + Tauri). O mesmo código vira o app de PC, o APK Android e a versão web.
apps/site         Site de apresentação e downloads.
packages/core     Regras do app: trilhas, exercícios, domínio por conceito, planejador, IA.
packages/ingest   Leitura de PDF, Word, PowerPoint e OCR.
supabase/         Banco das turmas e do Premium, e as funções do servidor (IA e pagamentos).
```

| Parte | Tecnologia |
| --- | --- |
| Interface | React 19, TypeScript, Vite |
| App de PC e Android | Tauri 2 (Rust) |
| Dados no aparelho | SQLite (no navegador: sql.js + IndexedDB) |
| Login, turmas e Premium | Supabase (Postgres com RLS, Auth, Edge Functions) |
| IA | Groq (`openai/gpt-oss-120b`) pela função do servidor; opcionalmente provedores próprios ou modelos locais |
| Leitura de arquivos | pdf.js e Tesseract.js (OCR em português, roda no aparelho) |
| Pagamentos | Kiwify (webhook libera o Premium pelo e-mail da compra) |
| Entrega | GitHub Actions: testes, instaladores assinados, APK e site no GitHub Pages |

### Decisões técnicas

- **Tauri em vez de Electron.** O instalador fica bem menor e o app usa menos memória, o que importa em PC de escola. Com o Tauri 2, o mesmo projeto também gera o APK Android.
- **Dados ficam no aparelho.** O progresso e os materiais ficam em SQLite local. Assim o app abre rápido, funciona offline e o servidor guarda só o necessário (login, turmas e plano).
- **IA no servidor, com cota.** Pedir para um aluno criar uma chave de API não funciona na prática. Então a chave fica numa Edge Function do Supabase, que confere o login e limita os pedidos por dia por usuário. Isso mantém o custo previsível e a chave nunca chega ao app.
- **Groq como IA padrão.** Responde muito rápido e tem um plano gratuito que cabe na fase de testes. O código conversa com vários provedores pela mesma interface, então trocar de provedor é configuração, não reescrita.
- **A IA pode errar, então o app confere.** Lições geradas passam por uma checagem (tamanho da explicação, número de questões) e, se vierem fracas, o app pede de novo dizendo o que faltou.
- **Supabase.** Postgres de verdade, login pronto e regras de acesso no próprio banco (RLS), sem precisar manter um servidor.
- **Um código, quatro plataformas.** A mesma interface React roda no Windows, Linux, Android e navegador. Só o que depende do sistema (cofre de senhas, arquivos) fica no lado Rust.

## Rodando

Requisitos: Node 22+, pnpm 10, Rust estável. No Linux, as dependências do Tauri (`libwebkit2gtk-4.1-dev`, `librsvg2-dev`, `libdbus-1-dev`, `patchelf`).

```bash
pnpm install
pnpm tauri dev          # app de desktop
pnpm dev                # só a interface no navegador (dados no IndexedDB)
pnpm tauri build        # instaladores (Windows: .exe/.msi; Linux: .deb/.AppImage)
```

Os instaladores e o APK também saem da CI (GitHub Actions). Cada merge na `main` publica uma versão nova em [study-quest-releases](https://github.com/miguel-sccp/study-quest-releases/releases), e o app de desktop se atualiza sozinho.

## Testes

```bash
pnpm typecheck
pnpm test                                             # núcleo, importação e app (Vitest)
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
pnpm --filter @sq/desktop e2e                         # fluxo completo no navegador (Playwright)
```

Em ambientes com Chromium pré-instalado: `SQ_CHROMIUM=/caminho/do/chrome pnpm --filter @sq/desktop e2e`.

## Privacidade e segurança

- Materiais e progresso ficam no aparelho. O servidor guarda só login, turmas, plano e a contagem de uso da IA.
- Leitura de arquivos e OCR são locais. Arquivos importados são validados pelo conteúdo, não pela extensão, e nunca executados.
- Antes de usar a IA, o app mostra o que será enviado e para qual provedor.
- Chaves de API próprias ficam no cofre do sistema (Windows Credential Manager, Keychain, Secret Service) e nunca chegam à interface, ao banco, a backups ou a logs. A chave da IA pronta fica só no servidor.
- Regras de acesso (RLS) no banco: cada aluno só vê as próprias turmas e o próprio uso.

## Autor

Feito por **Miguel**, do zero, com ajuda de IA (Claude) para programar. As decisões de produto, de arquitetura e de negócio são minhas, e eu sei explicar cada uma delas.

Documentação técnica: [ARCHITECTURE.md](ARCHITECTURE.md) · Próximos passos: [ROADMAP.md](ROADMAP.md) · Histórico: [CHANGELOG.md](CHANGELOG.md)
