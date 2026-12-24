# Como ligar o Premium

## Agora: Premium grátis (sem venda)

Enquanto a venda não está ligada, o Premium é grátis: a migração
`supabase/migrations/20261219000000_premium_gratis.sql` cria `premium_config` com `free_enabled = true`.
No app, todo botão "Assinar/Torne-se Premium" abre um **checkout de teste** (`/premium/assinar`): plano,
e-mail, telefone, CPF e forma de pagamento (crédito, débito, Pix, PayPal). A tela avisa que é teste e não
cobra nada. Telefone, CPF e cartão só passam por uma conferência de formato no aparelho, não são salvos nem
enviados, e são apagados ao confirmar. Depois disso o app só chama `claim_free_premium`, que libera 30 dias
de Premium para a conta (dá para repetir para estender).

- Mudar os dias: `update public.premium_config set free_days = 60;`
- Desligar o grátis (quando a Kiwify estiver pronta): `update public.premium_config set free_enabled = false;`
  O app volta a mostrar "Assinar Premium" e quem já ativou fica com o Premium até a data que tinha.
- Tirar o Premium grátis de todo mundo na hora:
  `update public.premium_access set until = least(until, now()) where source = 'gratis';`

## Benefícios

IA do Study Quest até 200 pedidos por dia (7 no grátis), IA própria, estatísticas avançadas, redação e
simulado ENEM ilimitados, ouvir a lição, cor do app e **avatares exclusivos com moldura dourada**
(o avatar fica só no aparelho, em `lib/avatar.ts`; todo mundo escolhe entre os 6 básicos).

## Foto de perfil e molduras

Migração `20261219100000_foto_e_molduras.sql`:
- **Foto (para todos):** o aluno envia em Configurações → Perfil. O app reduz para 256 px (sem localização do
  celular) e guarda no bucket privado `fotos`. A foto fica **pendente** e só aparece para os colegas depois
  que um moderador aprova na tela **Moderação** (`/moderacao`). Colegas de turma podem denunciar: a foto
  volta para pendente até ser revista.
- **Moderação por IA** (migração `20261219300000_moderacao_ia.sql` + função `moderar-foto`): logo depois do
  envio, o app chama `moderar-foto`, que manda a foto ao Llama Guard 4 no Groq. Segura = aprovada, imprópria =
  recusada; se a IA falhar, a foto fica pendente (escondida). Crie uma chave só para isso em
  console.groq.com → API Keys e cadastre em Supabase → Edge Functions → Secrets como `GROQ_MODERACAO_KEY`.
- **Denúncias:** com motivo (nudez, nazismo, racismo, outro). Com 10 denúncias de pessoas diferentes por
  nudez, nazismo ou racismo, a foto some na hora e vai para a fila do dono na tela Moderação, mesmo que a IA
  tenha aprovado.
- **Dono/moderador:** `insert into public.moderators (user_id) select id from auth.users where email = '...';`
- **Molduras (só Premium):** dourada, explosiva de testador (quem ativou no checkout de teste; o direito fica
  para sempre em `user_badges`) e explosiva de 30 dias (estudou em 30 dias diferentes, contado no aparelho).

## Ranking

Migração `20261219200000_ranking.sql` (depois da de fotos). Menu **Ranking**: nacional ou do seu estado,
filtro por categoria (Geral, Linguagens, Matemática, Natureza, Humanas, Redação). Entrar é opcional, com
apelido, estado e categoria. Mostra avatar, moldura e a foto só se aprovada. O XP é contado no aparelho, então
o servidor aceita no máximo 200.000 na primeira vez e depois até 3.000 por dia.

## Depois: venda pela Kiwify

O código do Premium já está pronto: a tabela e as funções no Supabase, o webhook da Kiwify
(`supabase/functions/kiwify`), a tela do Premium no app e a seção de planos do site.
Falta só ligar as peças, nesta ordem.

## 1. Criar as tabelas no Supabase

No painel do projeto, abra **SQL Editor**, cole todo o arquivo
`supabase/migrations/20261210000000_premium.sql` e clique em **Run**.

Isso cria `premium_access` (quem tem Premium e até quando) e `premium_codes` (códigos de presente),
e as funções `premium_grant`, `premium_revoke`, `premium_plan_for`, `redeem_premium_code` e
`create_premium_codes`. O script pode rodar de novo sem estragar nada.

Para conferir:

```sql
select to_regclass('public.premium_access'), to_regclass('public.premium_codes');
```

## 2. Testar com um código (sem Kiwify)

Ainda no SQL Editor:

```sql
select * from public.create_premium_codes(1, 7, 'premium', 'teste');
```

No app, entre na sua conta, abra **Configurações → Premium**, digite o código e confira se o
plano muda para Premium por 7 dias.

## 3. Criar os produtos na Kiwify

Crie as assinaturas na Kiwify (o app e o site mostram estes preços; mude em `PRICE` no
`apps/site/index.html` e em `apps/desktop/src/lib/prices.ts` se quiser outros):

| Produto | Preço | Plano no app | Validade |
|---|---|---|---|
| Study Quest Premium (mensal) | R$ 19,90 por mês | Premium | 1 mês |
| Study Quest Premium (anual) | R$ 149 por ano | Premium | 1 ano |
| Study Quest Professor (mensal) | R$ 39,90 por mês | Professor | 1 mês |
| Study Quest Professor (anual) | R$ 299 por ano | Professor | 1 ano |

O nome do produto do professor precisa ter a palavra **professor** (maiúscula ou minúscula, em
qualquer lugar do nome): é assim que o webhook sabe qual plano liberar. O resto do nome é livre.
Os produtos do Premium **não** podem ter essa palavra no nome.

A validade vem da Kiwify: o webhook usa a data da próxima cobrança que ela manda e soma 3 dias de
folga. Se essa data não vier, usa a frequência da assinatura (anual = 366 dias, mensal = 31 dias).
Por isso a cobrança precisa estar como **anual** nos produtos anuais.

## 4. Ligar o webhook

1. Na Kiwify: **Apps → Webhooks → Criar webhook**
   - URL: `https://kajvgoomxwnlutcnzrnc.supabase.co/functions/v1/kiwify`
   - Eventos: Compra aprovada, Assinatura renovada, Reembolso, Chargeback, Assinatura cancelada,
     Assinatura atrasada
   - Token: copie o token que aparece no formulário (se a Kiwify deixar digitar, use um texto
     longo e aleatório).
2. No Supabase: **Edge Functions → Secrets → Add secret**, nome `KIWIFY_TOKEN`, valor = esse
   mesmo token.
3. Use o botão de teste da Kiwify. Nos logs da função `kiwify` deve aparecer uma resposta 200.
   Se aparecer 401 ("Assinatura inválida"), o token do Supabase não é o mesmo da Kiwify. Se
   aparecer 503, falta o segredo `KIWIFY_TOKEN`.

## 5. Links de compra e ligar a venda no site

Os 4 links da Kiwify já estão em `CHECKOUT` no `apps/site/index.html`:

| Produto | Link |
|---|---|
| Premium mensal | https://pay.kiwify.com.br/n0H1ZPq |
| Premium anual | https://pay.kiwify.com.br/FrEgO46 |
| Professor mensal | https://pay.kiwify.com.br/kRd2kcN |
| Professor anual | https://pay.kiwify.com.br/Yr4KmkN |

Enquanto `VENDA_LIGADA = false` (no mesmo arquivo), os botões do site continuam abrindo o checkout de
teste, que não cobra nada. Para ligar a venda: troque para `true`, faça merge na `main` (o workflow
**Site** publica de novo) e desligue o Premium grátis (`update public.premium_config set free_enabled = false;`),
para o app também mandar para o site de venda.

## 6. Publicar a função `ia` de novo

A função `ia` usa `premium_plan_for` para dar 200 pedidos por dia no Premium e 400 no Professor.
Ela já funciona sem a tabela (todo mundo fica no grátis), mas depois do passo 1 ela passa a
reconhecer o Premium sozinha. Publique de novo só se quiser o link novo do site na mensagem de
limite: `supabase functions deploy ia`.

## Reembolso e cancelamento

- Reembolso ou chargeback: o Premium acaba na hora.
- Cancelamento ou atraso: o Premium continua até o fim do período pago e depois acaba sozinho.
