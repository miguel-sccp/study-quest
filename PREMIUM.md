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

IA do Study Quest até 200 pedidos por dia (20 no grátis), IA própria, estatísticas avançadas, redação e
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

## Depois: venda pela Kiwify (pronta, desligada)

Já está tudo pronto e desligado: as tabelas e funções do Premium no Supabase (aplicadas em 19/12/2026),
a função `kiwify` que recebe os avisos de compra e confere a assinatura, a tela do Premium no app e a
seção de planos do site. Enquanto `VENDA_LIGADA = false` no site e `free_enabled = true` no banco, todo
mundo usa o checkout de teste. Nada cobra ninguém.

### Quando você criar a conta na Kiwify

1. **Abrir e verificar a conta** na Kiwify no nome de quem vai receber (é a Kiwify que pede os documentos).
2. **Criar os produtos** (assinaturas). Preços que o site mostra (mude em `PRICE` no `apps/site/index.html`):

   | Produto | Mensal | Anual |
   |---|---|---|
   | Study Quest Premium | R$ 9,90 | R$ 79 |
   | Study Quest Professor | R$ 29 | R$ 239 |

   O nome do produto do professor precisa ter a palavra **professor**: é assim que a função sabe o plano.
3. **Criar o webhook** na Kiwify (Apps → Webhooks):
   - URL: `https://kajvgoomxwnlutcnzrnc.supabase.co/functions/v1/kiwify`
   - Eventos: Compra aprovada, Assinatura renovada, Reembolso, Chargeback, Assinatura cancelada,
     Assinatura atrasada.
4. **Cadastrar o segredo** no Supabase (Edge Functions → Secrets). Você mesmo cola o valor; ninguém mais
   precisa ver. Um dos dois, conforme o que a sua conta da Kiwify mostrar:
   - `KIWIFY_PUBLIC_KEY`: a chave pública dos webhooks (texto que começa com `-----BEGIN PUBLIC KEY-----`),
     para a assinatura nova (cabeçalho `x-kiwify-digital-signature`, Ed25519).
   - `KIWIFY_TOKEN`: o token do webhook, para a assinatura antiga (`?signature=` na URL).
5. **Publicar a função de novo** (`supabase functions deploy kiwify`), porque a versão nova entende os dois
   jeitos de assinatura.
6. **Testar** com o botão de teste da Kiwify e olhar os logs da função `kiwify`: 200 = certo;
   401 = assinatura não bateu (segredo errado); 503 = falta o segredo.
7. **Ligar a venda:**
   - No site (`apps/site/index.html`): cole os links `pay.kiwify.com.br/...` em `CHECKOUT` e troque
     `VENDA_LIGADA` para `true`. O merge na `main` publica o site de novo.
   - No banco: `update public.premium_config set free_enabled = false;` (o app volta a mostrar
     "Assinar Premium" e abre o site; quem ativou o teste fica com o Premium até a data que tinha).

A pessoa compra com um e-mail na Kiwify e entra no app com o **mesmo e-mail**: o Premium aparece sozinho.

### Códigos de presente (já funcionam)

```sql
select * from public.create_premium_codes(1, 7, 'premium', 'teste');
```

A pessoa digita o código em Configurações → Premium.
