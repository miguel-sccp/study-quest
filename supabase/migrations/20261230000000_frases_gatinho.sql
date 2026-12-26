-- Frases do gatinho do Início (0.2.11): a função "frases-gatinho" pede à IA uma lista por dia e idioma
-- e guarda aqui, para todo mundo usar a mesma lista. Não gasta o limite de IA de ninguém e nada do aluno vai junto.
create table if not exists public.cat_phrases (
  day date not null,
  lang text not null check (lang in ('pt', 'en', 'es')),
  phrases jsonb not null,
  created_at timestamptz not null default now(),
  primary key (day, lang)
);
-- Só a função do servidor (chave de serviço) lê e grava.
alter table public.cat_phrases enable row level security;
revoke all on public.cat_phrases from public, anon, authenticated;
