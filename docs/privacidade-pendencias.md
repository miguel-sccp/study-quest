# Privacidade: o que falta antes de valer

Páginas `apps/site/privacidade.html`, `cookies.html`, `dados-dos-alunos.html` e `responsavel.html` (dezembro de 2026).
**Não é parecer de advogado.** Um advogado precisa revisar antes de escolas usarem.

Já decidido pelo Miguel (23/12/2026): controlador Miguel Reis Ribeiro de Almeida (sem CPF/CNPJ na página
pública); encarregado é o próprio controlador pelo e-mail do site; menores de 12 só com autorização do responsável
por e-mail; registro do Premium guardado por 5 anos; registros técnicos por até 6 meses.

Ainda em amarelo, para o advogado: base legal das turmas quando a escola contrata, mecanismo de transferência
internacional (art. 33), papel da escola (controladora ou não) no plano Professor, e o item da Kiwify quando a venda ligar.

## Para publicar a autorização do responsável

1. Aplicar a migração `supabase/migrations/20270103000000_consentimento_responsavel.sql`.
2. Publicar a função nova e as duas alteradas: `supabase functions deploy responsavel ia executar`.
3. Supabase → Authentication → URL Configuration → Redirect URLs: adicionar
   `https://studyquestapp.com.br/responsavel.html*`.
4. Supabase → Authentication → Email Templates, trocar o texto de **Invite user** e de **Magic Link** (o app não usa
   esses dois para mais nada):
   - Assunto: `Study Quest: autorize a conta do seu filho ou filha`
   - Corpo:
     ```html
     <p>Olá!</p>
     <p>Uma criança informou este e-mail ao criar uma conta no Study Quest, um app de estudos, e disse que tem menos de 12 anos.
     Pela Lei Geral de Proteção de Dados, a conta só pode ser usada com a autorização de um dos pais ou do responsável.</p>
     <p><a href="{{ .ConfirmationURL }}">Ver o pedido e autorizar ou não</a></p>
     <p>Se você não conhece esse pedido, é só ignorar este e-mail.</p>
     ```
5. SMTP próprio (Authentication → Emails → SMTP Settings): o Miguel ligou o Brevo em 30/12/2026, ainda sem teste.
   Sem ele, o envio padrão do Supabase só entrega para e-mails da equipe do projeto.
6. Teste com e-mail de verdade, logo depois de publicar: no app web, criar uma conta nova (e-mail A), escolher aluno,
   "Tenho menos de 12" e um outro e-mail seu (B) como responsável. Abrir o e-mail em B (olhar o spam), tocar no link,
   marcar "Sou pai, mãe ou responsável" e "Autorizo". Voltar ao app e tocar em "Já autorizou? Conferir": a conta abre.
   Depois, excluir a conta de teste no app.

Quem já tem conta (aluno ou "só quero estudar") vai ver uma vez a pergunta "Você tem 12 anos ou mais?".

## O que a lei pede e o rascunho ainda não faz (lido em 30/12/2026)

Fontes: LGPD (Lei 13.709/2018, texto compilado no Planalto) e ECA Digital (Lei 15.211/2025, texto atualizado na Câmara).

- **LGPD art. 14, §3º:** sem o consentimento, o dado de criança só pode ser coletado para contatar os pais,
  "utilizados uma única vez e sem armazenamento". O rascunho guarda a conta da criança e o e-mail do responsável
  enquanto espera a resposta. Proposta: apagar sozinho, depois de 7 dias, a conta de menor de 12 sem autorização
  (precisa de uma tarefa agendada no banco).
- **LGPD art. 14, §5º:** "todos os esforços razoáveis" para conferir que quem autorizou é mesmo o responsável. Hoje é
  o link no e-mail mais a caixa "sou pai, mãe ou responsável". Um advogado diz se basta.
- **LGPD art. 14, §1º:** consentimento "específico e em destaque": a página dos pais mostra o pedido sozinho, com a
  caixa e os dois botões.
- **ECA Digital art. 17, §4º, II:** a supervisão dos pais deve limitar recompensas e notificações que estendem o uso
  (o app tem XP, ofensiva e notificações). Não há controle dos pais no app.
- **ECA Digital art. 24:** contas até 16 anos ligadas à conta de um responsável. O artigo está no capítulo das redes
  sociais; o rascunho liga só até 12 anos. Um advogado diz se vale pro Study Quest (tem amigos e ranking).

## Onde o código ainda não bate com a política

1. **Trava só no app e na IA:** enquanto falta a autorização, o app não usa a conta e as funções `ia` e `executar`
   recusam. As outras funções do banco (turmas, ranking, amigos, foto) não conferem a autorização; quem mexer no
   código consegue contornar.
2. **Idade autodeclarada:** a própria pessoa diz se tem 12 anos ou mais.
3. **Registros técnicos por 6 meses:** a política diz "por até 6 meses", mas o Supabase guarda os registros por
   pouco tempo no plano atual. Se precisar guardar 6 meses de verdade (Marco Civil, art. 15), é preciso exportar.
4. **Marcação de empenho:** o aluno não vê no app. Pedidos de acesso (art. 18) precisam incluir essa marcação.
5. **Aviso ao entrar na turma** (`apps/desktop/src/lib/teacherPlan.ts`): não cita que o professor vê quando o aluno
   estudou pela última vez nem a marcação de empenho.
6. **Arquivos entregues nos trabalhos** (bucket `entregas`) ficam no armazenamento depois que a conta é excluída.
7. **Função `frases-gatinho`** não confere a autorização do responsável (só `ia` e `executar` conferem).
8. **Sem link no app:** o app não tem link para a política (abrir links externos no app pede permissão no Tauri).
9. **Google Fonts na página inicial:** manda o IP de quem visita ao Google. Dá para servir a fonte pelo próprio site.

## ECA Digital (Lei 15.211/2025, em vigor desde 17/03/2026)

Vale para serviços digitais direcionados a crianças e adolescentes ou de acesso provável por eles. Pontos que um
advogado deve avaliar no Study Quest:

- aferição de idade confiável (autodeclaração não basta, art. 9º, §1º, para conteúdo com restrição de idade);
- vinculação de contas de até 16 anos à conta de um responsável (art. 24), se aplicável (hoje só até 12 anos);
- ferramentas de supervisão parental (arts. 17 e 18) e configuração mais protetiva por padrão (art. 7º);
- sistemas de recompensa e notificações com limites para menores (art. 17, §4º): o app tem XP, ofensiva, ranking e notificações;
- proibição de perfilamento para publicidade (arts. 22 e 26): o app já não tem anúncios.

Fontes lidas em 23/12/2026: texto da lei no site da Câmara (lei-15211-17-setembro-2025) e Agência Senado (20/03/2026).
