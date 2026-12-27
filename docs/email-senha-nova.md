# E-mail de "Esqueci minha senha"

O app pede o link ao Supabase, e o link abre `https://studyquestapp.com.br/app/?nova-senha=1`, onde a pessoa cria a
senha nova. Vale para a web e para os apps instalados (o link sempre abre no navegador).

Sem nenhum ajuste funciona com o e-mail padrão do Supabase, em inglês e com **2 e-mails por hora no projeto inteiro**,
somando as confirmações de conta nova. Pela documentação, o e-mail padrão também pode recusar quem não é da equipe do
projeto. O modelo do e-mail só pode ser trocado depois de ligar um SMTP próprio (projeto grátis criado depois de
03/06/2026).

## No painel do Supabase

1. **Authentication → Emails → SMTP Settings**: ligar o SMTP próprio (Brevo). O limite passa a 30 por hora.
2. **Authentication → Emails → Reset password**: assunto e modelo abaixo.

Assunto: `Crie sua senha nova do Study Quest`

```html
<h2>Crie sua senha nova</h2>
<p>Alguém pediu para trocar a senha da sua conta no Study Quest. Se foi você, abra o link:</p>
<p><a href="https://studyquestapp.com.br/app/?nova-senha=1&token_hash={{ .TokenHash }}">Criar senha nova</a></p>
<p>O link vale por pouco tempo e só funciona uma vez. Se não foi você, ignore este e-mail: a sua senha continua a mesma.</p>
```

Este modelo usa `token_hash` de propósito: o link só é gasto quando a pessoa salva a senha. O link padrão é gasto por
qualquer programa que abra o e-mail antes dela, como o antivírus de alguns provedores.

Endereço de volta: não precisa entrar em Redirect URLs, porque fica no mesmo domínio da Site URL
(`https://studyquestapp.com.br`).

O Brevo já está na tabela de fornecedores da `privacidade.html` e em `dados-dos-alunos.html` nesta mudança: não publicar antes de ligar o SMTP.
Onde ele guarda os dados (França, Alemanha e Bélgica) vem da página "Data storage location" da ajuda do Brevo, lida em 27/12/2026.
