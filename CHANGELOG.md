# Changelog

## 0.2.18 alfa (31/12/2026): trilhas em caminho e questões com imagem

### Novo
- Trilhas em caminho: cada etapa é uma bolinha do cartão-resposta e o Otto anda até a próxima quando o aluno termina uma lição, deixando patinhas.
- Unidade pronta fica dobrada numa linha e abre no toque. No fim da trilha, o Otto ganha a caixa de papelão.
- Quando o desafio não abre por causa da média, o Otto espera na lição de nota mais baixa, com o botão Refazer.
- Questões com imagem: gráfico, triângulo, circuito, linha do tempo, cadeia alimentar e outros desenhos feitos pelo próprio app. O app refaz a conta, e a imagem que não bate com a resposta não aparece.
- "Esqueci minha senha" na tela de entrar: o link para criar uma senha nova chega por e-mail.
- Prova da turma: se a internet cair na hora de entregar, as respostas ficam guardadas e o botão "Enviar agora" manda depois.
- Links da Política de Privacidade e dos Termos de Uso no cadastro e em Configurações.
- Conta grátis: a cada 3 lições concluídas aparece um anúncio do próprio Premium, com um vídeo do Otto. Dá para fechar na hora, e o vídeo só toca se você apertar. Não aparece nas trilhas de turma, para alunos até o 6º ano nem para quem não informou a série.

### Mudado
- Prova da turma: a nota passa a ser contada no servidor. Para fazer e entregar, o aluno precisa estar na 0.2.18 ou no app do navegador.
- Foto de perfil: a IA decide sozinha e, quando recusa, explica o motivo.
- Nome, nome de usuário e apelido do ranking: o filtro agora pega siglas de xingamento e variações, e o servidor também confere.
- A página de assinar não tem mais campos de telefone, CPF e cartão: a compra é sempre no site, pela Kiwify.
- Excluir a conta apaga também o arquivo da foto de perfil.
- Site: cabeçalhos de segurança (só HTTPS, sem abrir dentro de outro site).
- As ferramentas usadas para montar e publicar o app ficam presas numa versão exata.

### Corrigido
- Lição: questão de colocar em ordem confere a sequência certa, "10%" e "10 %" valem igual, e o texto não mostra mais "\n".
- Lição: questão que põe um animal no nível errado da cadeia alimentar não aparece mais.
- No celular, a barra de cima do navegador fica na cor do tema escolhido no app, e o app abre direto no escuro sem piscar branco.
- Nomes de verdade como "Flávia dos Santos" e "Silva Dias" não são mais recusados por engano no cadastro.

## 0.2.17 alfa (28/12/2026): o Otto reage aos cliques e questões mais firmes

### Novo
- Clicar no Otto agora é cutucar: ora ele abre um olho, mexe o rabo ou dá um tapinha onde você clicou, ora reclama.
- Se insistir depois do aviso, ele se esconde, fica só o rabo, espia com os olhos e volta num susto com um miado. O miado segue o ajuste "Sons do app".
- Nos detalhes do gatinho, ele se esconde numa caixa de papelão e às vezes faz gracinhas sozinho.
- Com "reduzir movimento" ligado no aparelho, ele só fala e volta sem susto.
- O Otto aparece no começo da lição e na pergunta rápida.

### Mudado
- O app confere cada questão da IA antes de mostrar e descarta as que têm mais de uma resposta certa, gabarito diferente da conta ou assunto que a lição não ensinou.
- A lição abre direto no assunto, e várias frases ficaram mais naturais.

### Corrigido
- Provas e simulados: a tela não fica mais cortada no celular quando o nome da prova é comprido.
- Turmas: o botão "Entrar na turma" não quebra mais em duas linhas no computador.

## 0.2.16 alfa (27/12/2026): visual novo no app e no site

### Novo
- O gatinho aparece na primeira tela, no começo da lição, na correção e no fim, e fala com o aluno.
- Cada raça do gatinho tem 3 falas próprias na tela de escolher.
- O gatinho oferece uma dica quando a questão demora ou quando o aluno erra.
- Amigos: procurar pelo nome (só acha quem deixou) e, no Android, por um contato do celular. O app recebe só o nome do contato escolhido e não guarda.
- Turmas: tempo limite na prova e entrega de arquivo no trabalho (PDF, Word ou foto, até 10 MB).

### Mudado
- Letra, cores, cantos e botões novos em todas as telas, no tema claro e no escuro.
- As opções das questões parecem um cartão-resposta de prova.
- O aviso de que as questões são da IA aparece uma vez por lição, e não em cada questão.
- Textos mais curtos, em português, inglês e espanhol.
- Premium: os 3 benefícios principais primeiro e o resto em "Ver tudo".

## 0.2.15 alfa (27/12/2026): correção mais justa e consertos do teste completo

### Mudado
- O app agora abre o site no endereço novo, studyquestapp.com.br.
- Pergunta que pede explicação vira questão em que o aluno escreve, vê a resposta esperada e diz quanto acertou.
- Sair da lição no meio volta para onde parou, por 3 dias, no mesmo aparelho.
- O desafio abre com média de 80% ou mais, e o cadeado explica isso.
- A trilha rápida cabe em 1 hora, e o tema aceita até 200 letras, com aviso quando passa.
- Sair e Excluir conta também ficam nas Configurações.

### Corrigido
- Resposta certa recusada: valem "−4", "c = -8", "H+", "2e-", a fórmula digitada no teclado e os termos de uma soma em outra ordem.
- Resposta errada aceita: a folga da conta acompanha o tamanho da resposta, e fórmula parecida (NADPH no lugar de NADP⁺) não passa mais.
- Simulado da IA: uma segunda conferência tira a questão com gabarito que não bate ou com duas respostas certas. Se faltar questão, o app avisa e cria as que faltam.
- Redação: a nota não cai mais para zero por erro da IA; zero só vale quando duas correções concordam.
- Lições: conferência dos fatos mais comuns, fórmulas desenhadas como fórmula e questão de ordenar só com uma ordem certa.
- No primeiro erro, o app pede para tentar de novo em vez de mostrar a resposta.
- O tutor responde à pergunta nova, com a conversa em ordem.
- Tema claro: a barra de "Correto" e "Ainda não" ficou legível.
- Simulado em branco avisa quantas faltam antes de entregar, e o do ENEM aparece no histórico e no relatório do mês.
- Enter confirma a resposta, as lacunas cabem a resposta inteira e os dias estudados batem em todas as telas.
- Frases que apareciam em português no app em inglês e espanhol foram traduzidas.

## 0.2.14 alfa (26/12/2026): Configurações em nova ordem

### Mudado
- Configurações começam pelo Perfil, tudo num cartão só: nome, nome de usuário, foto, avatar e moldura (e as metas logo abaixo). Depois vêm "Como você usa o Study Quest", a IA, o Premium, e então idioma, aparência e sons, notificações, progresso na conta, backup, atualizações e privacidade.
- A raça do gatinho saiu das Configurações; ela fica no botão Personalizar, embaixo do gatinho do Início.

## 0.2.13 alfa (26/12/2026): gatinho fofo e meio vilão

### Mudado
- O balãozinho do gatinho do Início agora usa 20 falas fixas de um gato fofo e meio vilão, escolhidas pelo Miguel (com tradução em inglês e espanhol), no lugar das frases geradas pela IA.

## 0.2.12 alfa (26/12/2026): toda atividade da turma no app e música lo-fi

### Adicionado
- Toda atividade da turma dá para fazer dentro do app. Prova e simulado com questões: o aluno faz ali mesmo e a nota sai pelos acertos. Trilha (tipo novo): o professor escolhe uma trilha publicada na turma e o aluno abre e estuda no app (baixa sozinha se precisar). Redação: escreve no app. Tarefa, trabalho, lista, prova sem questões e outros: o aluno faz e entrega a resposta escrita no app (pode colar o link de um arquivo), e o professor lê, dá a nota e comenta em "Entregas e notas". Vale também para as atividades criadas antes desta versão.
- Música lo-fi de fundo: botão de música no topo (celular) e no menu (computador), e em Configurações com volume. A música é feita na hora pelo próprio app, sem gravação de ninguém, então não tem direito autoral. Fica lembrada e volta no primeiro toque quando você abre o app.

### Corrigido
- No celular, o cartão da atividade (professor e aluno) espremia o nome numa coluna de uma letra por linha; agora o nome ocupa a linha toda e os botões vão para baixo.
- "vale 0 pontos" não aparece mais no bimestre quando nenhuma atividade vale nota.

## 0.2.11 alfa (26/12/2026): gatinho que brinca e fala, estudar pra prova e atividades da turma no app

### Adicionado
- Gatinho do Início: tocar nele faz uma das seis gracinhas e ele fala uma frase num balãozinho. Sozinho, ele respira, cochila e brinca de vez em quando, e às vezes fala também. As frases vêm de uma lista que a IA faz uma vez por dia para todo mundo (no seu idioma), sem gastar o seu limite de IA; sem internet, ele usa frases fixas.
- Botão "Personalizar" embaixo do gatinho: abre a cor de agora, os dias que faltam para o gato de fogo e a escolha da raça (lá o gatinho também brinca e fala). A raça também voltou para Configurações.
- Estudar pra essa prova: logo depois de cadastrar uma prova, o app oferece montar uma trilha com o conteúdo dela; depois de criar, abre o plano já com a data da prova. No resultado de um simulado (e quando ainda não há questões para montar um) aparece o mesmo atalho.
- Atividades da turma feitas no app: na prova ou no simulado, o professor escolhe as questões (de "Simulados da turma") e o aluno faz ali mesmo, com a nota saindo sozinha pelos acertos. No trabalho, o aluno entrega o texto dentro do app (pode colar o link de um arquivo) e o professor lê, dá a nota e comenta.

### Mudado
- O gatinho da tela de início aparece com a raça escolhida (cores, máscara do siamês, focinho do frajola, manchas do tricolor, listras e pelo fofo do persa). Com a ofensiva apagada ele fica desbotado, e com 30 dias de ofensiva ganha as chamas do gato de fogo. A raça padrão continua mudando de cor com a ofensiva.
- Tocar no gatinho não abre mais a telinha dele: agora é o botão Personalizar.

## 0.2.10 alfa (26/12/2026): toque nos cards do Início

### Adicionado
- No Início, tocar em cada número abre uma telinha com o detalhe (sobe de baixo no celular, aparece no meio da tela no computador):
  - Ofensiva: calendário dos dias estudados (dá para voltar meses) e o recorde.
  - XP de hoje: de qual lição veio cada XP, quanto falta para a meta e o gráfico da semana.
  - Minutos de hoje: tempo por lição e quanto falta para a meta do dia.
  - Minutos do mês: gráfico dia a dia, quanto falta para a meta do mês e quantos minutos por dia isso dá.
- Tocar no gatinho: ele faz uma gracinha sorteada entre seis (abre um olho e volta a dormir, se espreguiça e boceja, pulinho assustado, ronrona com ondinhas, lambe a patinha e passa na orelha, chicotinho com o rabo) e depois abre a telinha dele, com a cor de agora, quantos dias faltam para o gato de fogo e a escolha da raça.
- Todos os blocos do Início abrem a tela certa ao tocar, mesmo vazios: Revisões de hoje → revisão; Revisão dos erros → refazer erros (ou a tela do Premium na conta grátis); Próximas provas → Provas; Sugestões → a primeira sugestão; cada atividade do Plano de hoje → a atividade (ou a trilha, se já foi feita); "planejados" → o plano.
- Últimos 7 dias: no Premium abre o detalhe da semana (tempo, XP e lições de cada dia, média, metas batidas e comparação com a semana passada). Na conta grátis abre o gráfico com um aviso curto e o botão Torne-se Premium.
- A logo no canto de cima volta para o Início, no computador e no celular.

### Mudado
- A escolha da raça do gatinho saiu de Configurações e fica na telinha que abre ao tocar no gatinho.

## 0.2.9 alfa (25/12/2026): anel no XP de hoje

### Adicionado
- No Início, o XP de hoje ganhou um anel de progresso igual aos de minutos, com meta do dia. A meta acompanha a meta de minutos: 30 min → 100 XP (entre 50 e 300).

### Corrigido
- A saudação do Início troca sozinha de "Boa tarde" para "Boa noite" (e de manhã para tarde) mesmo com o app aberto.

## 0.2.8 alfa (24/12/2026): tela cheia no computador

### Adicionado
- Tela cheia no app de Windows e Linux: F11 liga e desliga, Esc sai, e há a opção "Tela cheia" em Configurações → Aparência e sons. O app lembra a escolha e abre do mesmo jeito da próxima vez. No Mac fica para a próxima versão.

### Corrigido
- No iPhone, o botão de assinar o Premium leva ao site de venda (antes abria a tela de checkout de teste).

## 0.2.7 alfa (24/12/2026): venda ligada, IA no seu idioma, ferramentas nos exercícios e tela de descanso

### Adicionado
- Venda pela Kiwify ligada: Premium mensal R$ 19,90, Premium anual R$ 149, Professor mensal R$ 39,90 e Professor anual R$ 299 (novo). O Premium e o Professor grátis foram desligados para quem ainda não tinha ativado; quem ativou continua até a data que tinha.
- Botão Ferramentas durante os exercícios (lição, desafio, revisão, simulados e Simulado ENEM), no celular e no computador. No simulado da turma, o professor pode bloquear as ferramentas (liberado por padrão).
- A IA responde no idioma escolhido (inglês ou espanhol) também na correção da redação, no terminal de código, nas trilhas por tema, no teste de nível e na resposta da denúncia de questão. As mensagens do planejador e da correção das respostas aparecem traduzidas.
- Tela de descanso: depois de 1 minuto sem mexer, aparece a logo com o gatinho dormindo em cima. Qualquer toque, clique ou tecla volta para a mesma tela. Não abre em lição, exercícios, revisão, simulados, ENEM e Redação.
- Fórmulas desenhadas nos títulos de lição, etapa, unidade e no plano de hoje.

### Corrigido
- Com a venda ligada, o botão Assinar Professor do app levava a uma tela sem saída; agora mostra "Assinar no site".
- Texto espremido nas molduras do perfil, na linha da IA em Configurações e no quadro de ofensiva do Início no celular.

## 0.2.6 alfa (24/12/2026): tema de Natal e idiomas

### Adicionado
- App em português, inglês e espanhol. Em Configurações → Idioma o aluno escolhe; o padrão é o idioma do sistema (outros idiomas caem no português). Datas e números seguem o idioma; preços continuam em reais. As lições, o banco de questões, o ENEM e a redação continuam em português, porque são feitos para o Brasil. O tutor da IA explica no idioma escolhido.
- Traduções feitas por IA, sem revisão humana ainda. Os textos ficam em `apps/desktop/src/locales/en.json` e `es.json` (português → tradução); um teste falha se faltar alguma frase. Para conferir: `node apps/desktop/scripts/i18n-extract.mjs --check`.
- Site: página principal em português, inglês e espanhol, com seletor PT/EN/ES no menu do topo (segue o idioma do navegador).
- Tema de Natal: o gatinho (o da ofensiva e o da abertura, em todas as raças) ganha gorrinho vermelho e cachecol verde, e uma neve leve cai por cima do app inteiro (computador, Android e navegador). A neve não pega clique, fica atrás das janelas e avisos, usa menos flocos no celular e some para quem pediu menos movimento no sistema.
- Liga sozinho de 1º de dezembro até 6 de janeiro. Para desligar antes, trocar `CHRISTMAS_THEME` para `'off'` em `apps/desktop/src/lib/season.ts`.

## 0.2.5 alfa (24/12/2026): moderadores, troca de plano e som de abertura

### Adicionado
- Moderador troca o próprio plano (Grátis, Premium ou Professor) sem pagar, em Configurações → Premium. A troca substitui o plano que a conta tinha.
- Dono do app, na tela Moderação → Dono: busca uma conta pelo nome de usuário ou e-mail, troca o plano dela e coloca ou tira moderadores. A conta do dono não pode ser tirada.
- Moderação → Questões reportadas: as questões que os alunos reportaram com motivo, já separadas pela IA (Conferir, IA discorda, IA achou problema, IA resolveu). O moderador marca como revista.
- Banco: tabela `plan_changes` (guarda o plano antigo antes de cada troca) e funções `set_my_plan`, `owner_*`, `list_question_reports`, `review_question_report`. Tudo conferido no servidor: quem não é moderador ou dono recebe erro.

### Corrigido
- Som de abertura atrasado no iPhone (site): o Safari só libera o som no primeiro toque, e a abertura saía nessa hora, com a tela inicial já aberta. Agora ela toca junto com o gatinho quando o navegador deixa e fica muda quando não deixa. O som também é liberado no primeiro toque, clique ou tecla, para os cliques tocarem logo.

### Corrigido (cartão de Fórmula no celular)
- Comando ou código que a IA mandava como "fórmula" (ex.: `javac NomeDoArquivo.java`) aparecia como conta, em itálico, gigante e cortado no iPhone. Agora aparece como código, inteiro, quebrando a linha se precisar.
- Fórmula comprida diminui sozinha até caber na largura do cartão; se nem assim couber, rola só dentro do cartão (antes o começo sumia para fora da tela).
- Na legenda da fórmula, símbolo comprido (ex.: NomeDoArquivo) ficava em cima do texto. Agora o texto desce para a linha de baixo, e palavras inteiras aparecem em letra normal.

### Mudado (cartão de Fórmula)
- A IA foi orientada a não usar o cartão de Fórmula para comandos e código (vão como bloco de código na explicação).
- Teste de iPhone novo para o cartão de Fórmula.

## 0.2.4 alfa (23/12/2026): abas novas, videoaulas, animações e notificações

### Adicionado
- Videoaulas: botão "Ver videoaula" no fim da lição (nunca no meio). Mostra 2 ou 3 canais da matéria e abre a busca do tema no YouTube, no navegador. Grátis para todos.
- Notificações, que você liga em Configurações → Notificações (ou no convite do Início), cada tipo com sua chave: ofensiva (20h, se ela estiver para apagar), lembrete de estudar (no horário escolhido, se ainda não estudou), amigos (pedido novo, pedido aceito, amigo que passou você no desafio da semana), ranking (quando alguém passa você) e professor (atividade nova e nota lançada). No Android, ofensiva e lembrete de estudar chegam com o app fechado; o resto chega com o app aberto. Botão "Mandar uma de teste".
- Banco: função `my_class_grades` (só leitura) para o aviso de nota lançada.

### Mudado
- Celular: sem a aba "Mais". Abas Início, Biblioteca, Turmas, Social e Perfil. O Início ganhou atalhos grandes (Estudar um tema, Provas, Simulado ENEM, Redação ENEM, Revisar); Social junta Ranking, Amigos e Conquistas; Perfil junta Premium, Relatório do mês e Configurações.
- Mais animação: o texto da lição entra em sequência, fórmulas aparecem com fade e leve zoom, questão certa dá um pulinho, troca de tela com fade curto. Tudo abaixo de meio segundo e desligado quando o sistema pede menos movimento.

## Não lançado: versão web no celular (iPhone)

### Corrigido
- No iPhone a tela não mexe mais para os lados nem "quica": a página fica parada e só o conteúdo rola. A barra de cima e as abas de baixo ficam fixas.
- O Safari não dá mais zoom sozinho ao tocar num campo (letra de 16px nos campos no celular), que deixava a tela torta.
- Toque duplo não dá zoom sem querer (a pinça continua funcionando).
- No Simulado ENEM pelo celular, a barra de Anterior/Próxima ficava por cima das abas de baixo.

### Mudado
- Versão web no celular mais parecida com o app: abas de baixo maiores com destaque na aba aberta, janelas que sobem de baixo como folha, avisos que respeitam o notch, barras que respeitam a área do notch e da barrinha de baixo do iPhone (também de lado), letras pequenas um pouco maiores e botões pequenos mais fáceis de tocar.
- Teste novo no CI com o motor do Safari (WebKit) em tamanhos de iPhone (375, 390, 393 e 440 px): confere em cada tela que nada passa da largura, que a tela não vai para o lado e que os campos não dão zoom, e guarda as prévias como artefato.

## Não lançado (0.2.3 alfa): plano Professor

### Adicionado
- Plano Professor (os alunos continuam de graça): turmas e alunos sem limite; atividades com tipo (tarefa, trabalho, prova, simulado, redação, aula) e valor opcional, somadas por bimestre (fecha por bimestre, padrão pela data); notas opcionais (o professor liga), cada aluno vê só as dele; boletim e planilha (CSV) para o diário da escola; tarefas com prazo que aparecem no Início do aluno; simulado com as questões do próprio professor; redações da turma com correção por competência da IA (a nota final é do professor); relatório por aluno; mapa de calor da turma; ranking só da turma (o professor liga); alerta de quem não estuda há 7 dias; banco de aulas (links por matéria viram trilha); "Empenho" (empenhado, não empenhado, sem opinião), que só o professor vê.
- Teste grátis de 1 mês do plano Professor pelo checkout de teste (nada é cobrado; a venda pela Kiwify continua desligada).
- 7 dias de Premium grátis para conta nova; "Chame um amigo": quem indica ganha 1 mês de Premium quando o amigo assina.
- Fórmulas desenhadas de verdade (KaTeX), também com as lacunas de "Complete" dentro da fórmula.
- Botão "Reportar questão": segure 5 segundos e diga o motivo; a IA confere e, se tiver problema, troca a questão. Sem motivo, a questão fica e o aviso é guardado à parte.
- Texto das questões não pode ser selecionado nem copiado; no Android, print bloqueado nas atividades da turma.
- Nível da trilha: iniciante, avançado, super avançado ou "Deixa a IA decidir" (teste rápido de nível).
- Lembrete no fim do dia: a partir das 20h, quem tem ofensiva acesa e ainda não cumpriu a meta vê no Início "Falta pouco pra não perder sua ofensiva" (com o app aberto).
- Tela de início depois de criar a conta: "Como você vai usar o Study Quest?", com "Sou aluno" (escolhe a série: fundamental, médio ou faculdade), "Sou professor" (escolhe a escola num catálogo ou escreve em "Outra") e "Só quero estudar". Nada vem marcado, e ninguém precisa de professor para usar o app. O professor cai direto em "Criar minha primeira turma". Dá para trocar em Configurações. Uma escola escrita em "Outra" por 3 contas diferentes entra no catálogo sozinha.

### Corrigido
- Foto de perfil aprovada não aparecia: o app bloqueava imagens vindas do servidor. Agora a foto aparece no perfil, no ranking e na turma.

### Mudado
- A foto de perfil é decidida só pela IA de moderação: segura aparece, imprópria ou duvidosa é recusada, sem fila para ninguém. Se a IA não responder, o app pede de novo sozinho. Com 10 denúncias graves (nudez, nazismo ou racismo), a foto é recusada na hora.
- Preços: Premium R$ 19,90 por mês ou R$ 149 por ano; Professor R$ 39,90 por mês por professor.
- Só no Premium agora: revisão dos erros, relatório do mês e o novo simulado completo (até 45 questões por área). Continua grátis: lições, ofensiva, amigos, 7 usos de IA por dia, simulado curto de provas reais e 1 redação e 1 simulado da IA por semana.
- No plano grátis, quem cria turma pode ter 1 turma com até 30 alunos.

## 0.2.2 alfa (20/12/2026)

### Adicionado
- Raças do gatinho no Premium: laranja tigrado, siamês, persa, frajola, tricolor, azul-russo, preto e branco. Escolha em Configurações → Aparência e sons. A escolha fica neste aparelho; sem Premium volta o gatinho padrão.
- Novo gatinho 2D na abertura: ele dorme enrolado na almofada e, no "pim", levanta a cabeça, abre os olhos e acorda com as cores dele (o padrão dorme preto ou branco e acorda laranja).

## 0.2.1 alfa (20/12/2026)

### Adicionado
- Moldura de coração (anel rosa com coraçõezinhos batendo de leve) e a saudação "Bem-vinda, princesa", só de uma conta especial. A marca liga sozinha quando a conta é criada; o banco guarda só o hash do e-mail, nunca o e-mail no código. O ranking também mostra essa moldura.

## 0.2.0 alfa (20/12/2026)
A 0.2.0 alfa marca o fim da fase 0.1: o app está quase completo para o teste com turmas de verdade.

### Mudado
- IA do Study Quest no plano grátis: até 7 usos por dia (antes 20). O Premium continua com 200 por dia.

### Adicionado
- Abertura do app: "Study Quest" entra na tela com o gatinho ao lado (preto no tema escuro, branco no claro), um somzinho começa baixinho e cresce até um "pim", o gatinho fica laranja e a tela inicial aparece. Toque para pular.
- Gatinho mascote (versão provisória) no início, ao lado do foguinho: preto ou branco com a ofensiva apagada, laranja quando ela acende, mais laranja quanto maior a ofensiva, até virar o gato de fogo aos 30 dias.
- Animação e som quando a ofensiva acende ou sobe mais um dia.
- Sonzinhos leves nos cliques. Dá para desligar todos os sons em Configurações → Aparência e sons.
- Terminalzinho roda Java, Python, C, C++, C#, PHP e SQL de verdade, no servidor (pelo Wandbox, serviço gratuito; o código não fica guardado; até 150 execuções por dia por conta). JavaScript continua rodando dentro do app. Se o servidor não responder, a IA mostra a saída prevista e avisa.
- Ferramentinhas por matéria, com botão no topo da lição: terminalzinho (programação), tabuleirozinho (xadrez, com as regras completas e adversário fácil, médio e difícil no próprio app, sem IA), tradutorzinho (idiomas, com pronúncia) e calculadorazinha (matemática, física e química).
- Versão de professor: em Turmas, o professor abre o Painel do professor e vê quem estudou na semana, a matéria em que a turma mais erra no mês e as notas dos simulados da turma. Ele monta um simulado (provas reais ou criado pela IA) e todos os alunos fazem as mesmas questões; a nota vai para ele ao terminar. Ao entrar numa turma, o aluno é avisado do que o professor vê.
- Plano Professor: quem paga é o professor ou a escola, e os alunos da turma usam a IA do Study Quest com o limite do Premium, de graça. O Premium (molduras e avatares) continua separado.
- Moldura exclusiva de professor (plano Professor), e o ranking passa a mostrar a moldura do dono e a de professor.
- Terminal nas lições de programação: em lições de Java, Python, JavaScript, C, C++, C#, PHP ou SQL aparece o botão Terminal. O aluno escreve o código, roda e pede para a IA corrigir; também pode pedir um exercício da lição. JavaScript roda de verdade dentro do app, isolado (sem internet, arquivos ou acesso ao app, com limite de 3 segundos). As outras linguagens não têm compilador no app: a IA mostra a saída prevista e avisa disso.

### Corrigido
- Estudar um tema: a primeira lição falhava com "resposta em formato inválido" quando a lição tinha código (ex.: Java), porque o app confundia o bloco de código com a resposta da IA. Agora a trilha sai já com a primeira lição e as questões, de uma vez.

### Adicionado
- Redação por foto: escreveu no papel? Em Redação ENEM, toque em "Ler redação de uma foto" e a IA do Study Quest passa o texto para o app, do jeito que está escrito, para você conferir antes de corrigir. A foto não é guardada.
- Amigos e desafio da semana: adicione amigos pelo nome de usuário (eles precisam aceitar) e veja quem faz mais XP de segunda a domingo, com o vencedor da semana passada. O servidor guarda só quem é amigo de quem e o XP da semana.
- Entrar com nome de usuário: escolha um em Configurações → Nome de usuário e use ele no lugar do e-mail na tela de entrar. O e-mail nunca sai do servidor, e cada nome de usuário tem limite de tentativas erradas.
- Estudar um tema: ao criar a trilha, a IA já prepara a primeira lição (explicação e questões juntas) e o app abre direto nela.
- Contas mais bonitas nas lições: antes de salvar, o app revisa o que a IA escreveu e coloca as fórmulas no formato certo (nada de conta aparecendo como código). Também conserta respostas da IA com LaTeX mal escrito no JSON, que antes faziam a lição falhar.
- Códigos de presente do Premium mais seguros: o servidor guarda só o hash de cada código (12 letras e números, como ABCD-EFGH-2345), cada código vale uma vez, e cada conta tem limite de tentativas erradas. O campo fica em Configurações → Premium → Resgatar código.
- Versão web instalável na tela de início (iPhone: Compartilhar → Adicionar à Tela de Início; Android: Instalar app), com o ícone do Study Quest e abrindo em tela cheia, sem a barra do navegador.

### Corrigido
- Entrar com a conta num aparelho novo (ou na versão web) pedia o nome de novo, como se fosse outra pessoa. Agora o app espera trazer o progresso da conta antes de decidir, e, se a conta ainda não tem progresso salvo, usa o nome da conta em vez de perguntar.

### Adicionado
- Progresso pela conta: ao entrar, o app traz o progresso salvo na sua conta, e depois salva as mudanças a cada minuto. Se o aparelho e a conta mudaram ao mesmo tempo (ou o aparelho tem o progresso de outra conta), nada é sobrescrito sozinho: você escolhe qual fica em Configurações → Progresso na conta. O texto dos PDFs e as IAs configuradas continuam só em cada aparelho.
- Redação: escolha entre os temas que já caíram no Enem (1998 a 2026, com o ano), palpites do Study Quest (marcados como palpite) ou tema livre.
- Simulado: modo "Provas reais", com prova, ano, caderno e número de cada questão e o gabarito oficial. Começa com 20 questões do Enem 2023 (9 de Natureza, 11 de Matemática), copiadas do caderno oficial do Inep, sem figura nem texto de terceiros.
- Saudação no Início: "Bem-vindo, mestre" para o dono, "guardião" para moderadores, "pioneiro" para testadores e "veterano" para quem tem conta desde antes da 1.0.0 (que também ganha a moldura explosiva).
- Checkout de teste mostra a bandeira do cartão (Visa, Mastercard, Elo, Amex, Hipercard, Diners, Discover) enquanto você digita.
- Login obrigatório: o app abre na tela de Entrar ou Criar conta. Depois de entrar, a sessão fica salva e o app abre direto, também sem internet.
- Perfil: avatar (6 para todos, mais 8 no Premium), foto de perfil para todos com moderação por IA e denúncias, e molduras do Premium (dourada, explosiva de testador e explosiva de 30 dias de estudo).
- Ranking de XP nacional e por estado, com filtro por categoria; entrar é opcional e usa apelido.
- Premium em teste: "Assinar Premium" abre um checkout de teste (crédito, débito, Pix, PayPal) que não cobra nada e libera 30 dias. Os dados digitados não saem do aparelho.
- IA pronta ("IA do Study Quest"): já vem ligada, sem chave de API. Basta entrar na conta (menu Turmas). O servidor do Study Quest guarda a chave do Groq, chama a IA pela pessoa e limita o uso por pessoa por dia (padrão 40 pedidos). Continua possível adicionar a própria IA (Groq, Ollama…) e mudar a ordem ou desligar a IA pronta.
- Visual novo, limpo: tema claro e escuro (Configurações → Aparência, ou o atalho no menu; "Automático" segue o Windows), cores neutras com um verde só, títulos grandes, listas agrupadas no lugar de cartões cheios de ícones. Início e tela da trilha redesenhados (a trilha virou uma lista de etapas por unidade).
- Lição interativa: a lição gerada pela IA aparece um passo por vez, com barra de progresso, "Ver lição inteira", setas do teclado, e três tipos novos de passo: cartão de fórmula (fórmula grande e o significado de cada símbolo), exemplo resolvido revelado passo a passo, e pergunta rápida com resposta na hora.
- A IA passa a pedir lições nesse formato: uma ideia por passo, uma pergunta rápida depois de cada ideia importante, e cada fórmula do material com seu cartão e um exemplo com números.
- Provedores de IA Groq (chave gratuita, endereço fixo), Ollama e LM Studio (locais, chave opcional, sem custo e sem enviar o material para a internet).
- Lista de modelos buscada direto do provedor ao cadastrar/editar, com o mais forte marcado como ★ recomendado; ainda é possível digitar qualquer outro.

### Corrigido
- Fórmulas nas lições saíam tortas (subscritos e frações desalinhados) porque o estilo do KaTeX era de uma versão diferente da usada para desenhar a matemática.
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
