# Questões de provas reais

O simulado "Provas reais" usa só questões guardadas em `apps/desktop/src/lib/realExams.ts`
(não usa IA). Cada questão mostra prova, ano, caderno e número, e é corrigida pelo gabarito oficial.

## O que pode entrar
- Enunciado e alternativas copiados do caderno oficial, sem mudar nada.
- Resposta pelo gabarito oficial da mesma prova e caderno. Questão anulada não entra.
- `source.url` aponta para a página oficial da prova (Inep: gov.br/inep, provas e gabaritos).

## O que fica de fora
- Questão com texto de terceiros: linhas "Disponível em", "Adaptado de", nome de autor, jornal ou livro.
- Questão com figura, gráfico, tabela, mapa ou imagem.
- Prova de instituição que restringe o uso das questões.

## Como adicionar (Enem)
1. Baixe o caderno e o gabarito na página oficial do Inep (Provas e gabaritos do ano).
2. `pdftotext -layout caderno.pdf caderno.txt` e copie o texto da questão.
3. Confira a letra no gabarito oficial e, se for de exatas, resolva para conferir.
4. Rode os testes: `pnpm test` confere 5 alternativas, gabarito válido e fonte oficial.
