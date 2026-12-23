# Privacidade: o que falta antes de valer

Rascunho das páginas `apps/site/privacidade.html`, `apps/site/cookies.html` e `apps/site/dados-dos-alunos.html`
(dezembro de 2026). **Não é parecer de advogado.** Um advogado precisa revisar antes de escolas usarem.

## Campos para preencher (destacados em amarelo nas páginas)

Já preenchidos: controlador (Miguel Reis Ribeiro de Almeida, sem CPF/CNPJ na página pública) e data (23/12/2026).


- Encarregado de dados (art. 41 da LGPD), ou dizer que é o próprio controlador pelo canal de contato.
- Como o responsável dá o consentimento para menores de 12 anos.
- Prazo de guarda do registro do Premium por e-mail (quando houver venda).
- Prazo dos registros técnicos (logs) do Supabase.
- Mecanismo de transferência internacional (art. 33) e papel da escola (controladora ou não) no plano Professor.
- Tirar a faixa "Rascunho para revisão" depois de preencher.

## Onde o código não bate com o que a política deveria prometer

1. **Consentimento dos pais (art. 14, §1º):** o cadastro deixa escolher "1º ao 5º ano" e não pede consentimento
   de responsável. A política diz que menores de 12 precisam dele; falta a etapa no app (ou exigir que a escola colete).
2. **Foto depois de excluir a conta:** `delete_my_account` apaga `auth.users` e as tabelas em cascata, mas o arquivo
   `fotos/<id>/foto.jpg` continua no armazenamento (não há gatilho que apague). Corrigir no app (apagar a foto antes
   de chamar a função) ou apagar à mão.
3. **Premium por e-mail:** `premium_access` e `premium_codes.redeemed_email` ficam depois da exclusão da conta, e
   `premium_code_attempts` guarda o id da conta sem cascata. Decidir o prazo e escrever na política.
4. **Marcação de empenho:** o aluno não vê no app. Tudo bem, desde que pedidos de acesso (art. 18) incluam essa marcação.
5. **Aviso ao entrar na turma** (`apps/desktop/src/lib/teacherPlan.ts`): não cita que o professor vê quando o aluno
   estudou pela última vez nem a marcação de empenho.
6. **Checkout de teste:** pede CPF e dados de cartão a estudantes, mesmo sem salvar nem enviar. Melhor tirar esses campos.
7. **Sem aceite nem link no app:** o cadastro não mostra a política e o app não tem link para ela.
8. **Google Fonts na página inicial:** manda o IP de quem visita ao Google. Dá para servir a fonte pelo próprio site.

## ECA Digital (Lei 15.211/2025, em vigor desde 17/03/2026)

Vale para serviços digitais direcionados a crianças e adolescentes ou de acesso provável por eles. Pontos que um
advogado deve avaliar no Study Quest:

- aferição de idade confiável (autodeclaração não basta, art. 9º, §1º, para conteúdo com restrição de idade);
- vinculação de contas de até 16 anos à conta de um responsável (art. 24), se aplicável;
- ferramentas de supervisão parental (arts. 17 e 18) e configuração mais protetiva por padrão (art. 7º);
- sistemas de recompensa e notificações com limites para menores (art. 17, §4º): o app tem XP, ofensiva, ranking e notificações;
- proibição de perfilamento para publicidade (arts. 22 e 26): o app já não tem anúncios.

Fontes lidas em 23/12/2026: texto da lei no site da Câmara (lei-15211-17-setembro-2025) e Agência Senado (20/03/2026).
