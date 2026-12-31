-- Teste da limpeza dos prazos (20270104000000_limpeza_dos_prazos.sql) num Postgres DE MENTIRA, nunca no banco de verdade.
-- Como rodei em 30/12/2026: Postgres 16 local, este arquivo, depois a migração sem a linha do pg_cron, depois:
--   select public.limpar_prazos_vencidos();  -> {premium:1, codigos:1, trocas_de_plano:1, tentativas_codigo:1, tentativas_login:1}
--   ficam: ativo@ e quase@ (4 anos e 360 dias); códigos h2, h3 (nunca usado) e h4 (velho, mas nunca usado); a troca de 2 dias; as tentativas recentes.
--   rodar de novo apaga 0, e rodar a migração de novo não duplica a agenda. anon e authenticated não podem chamar a função.
create table public.premium_access (email text primary key, plan text, until timestamptz not null, source text, ref text, updated_at timestamptz default now());
create table public.premium_codes (code_hash text primary key, plan text default 'premium', days int, note text, created_at timestamptz default now(), redeemed_email text, redeemed_at timestamptz);
create table public.plan_changes (id bigint generated always as identity primary key, actor uuid, target_email text not null, old_plan text, new_plan text not null, created_at timestamptz not null default now());
create table public.premium_code_attempts (id bigint generated always as identity primary key, user_id uuid not null, at timestamptz not null default now());
create table public.login_attempts (id bigint generated always as identity primary key, username text not null, at timestamptz not null default now());
create role anon; create role authenticated;
-- pg_cron não existe aqui: um "cron" de mentira só para a migração rodar inteira.
create schema cron; create table cron.job (jobname text primary key, schedule text, command text);
create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job values (n,s,c) on conflict (jobname) do update set schedule=excluded.schedule, command=excluded.command; select 1::bigint $$;
insert into public.premium_access values
 ('velho@teste.com','premium', now() - interval '5 years 1 day','kiwify','a'),
 ('quase@teste.com','premium', now() - interval '4 years 360 days','kiwify','b'),
 ('ativo@teste.com','professor', now() + interval '20 days','kiwify','c');
insert into public.premium_codes (code_hash, days, redeemed_email, redeemed_at) values
 ('h1',30,'velho@teste.com', now() - interval '6 years'), ('h2',30,'novo@teste.com', now() - interval '1 year'), ('h3',30,null,null);
insert into public.premium_codes (code_hash, days, created_at) values ('h4',30, now() - interval '7 years');
insert into public.plan_changes (target_email,new_plan,created_at) values ('velho@teste.com','premium', now() - interval '5 years 2 days'), ('x@teste.com','gratis', now() - interval '2 days');
insert into public.premium_code_attempts (user_id, at) values (gen_random_uuid(), now() - interval '2 days'), (gen_random_uuid(), now() - interval '1 hour');
insert into public.login_attempts (username, at) values ('a', now() - interval '25 hours'), ('b', now() - interval '5 minutes');
