-- Teste de 20270105000000_nomes_ofensivos.sql num Postgres DE MENTIRA, nunca no banco de verdade.
-- Como rodei em 31/12/2026: Postgres 16 local com auth.users e auth.uid() de mentira, todas as migrações em ordem, depois este arquivo.
-- Qualquer falha para com erro. No fim, desfaz tudo (rollback).
begin;
create function pg_temp.sou(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', u::text, true) $$;
create function pg_temp.recusa(cmd text) returns boolean language plpgsql as $$
begin
  execute cmd;
  return false;
exception when sqlstate 'PT422' then
  if sqlerrm <> 'Esse nome tem palavras ofensivas. Escolha outro nome ou apelido.' then raise exception 'mensagem errada: %', sqlerrm; end if;
  return true;
end $$;

-- Cadastro.
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); d uuid := gen_random_uuid();
begin
  assert pg_temp.recusa($q$insert into auth.users (email, raw_user_meta_data) values ('x1@teste.com', '{"display_name":"vtnc"}')$q$), 'cadastro com sigla tinha que ser recusado';
  assert pg_temp.recusa($q$insert into auth.users (email, raw_user_meta_data) values ('x2@teste.com', '{"display_name":"Vtmnc fulano"}')$q$), 'cadastro com sigla e outra palavra';
  assert not exists (select 1 from auth.users where email like 'x_@teste.com'), 'a conta recusada não pode ficar pela metade';
  insert into auth.users (id, email, raw_user_meta_data) values (a, 'silvia@teste.com', '{"display_name":"Sílvia dos Santos"}');
  assert (select display_name from public.profiles where id = a) = 'Sílvia dos Santos';
  insert into auth.users (id, email) values (b, 'maria.clara@teste.com');
  assert (select display_name from public.profiles where id = b) = 'maria.clara', 'sem nome, usa o começo do e-mail';
  insert into auth.users (id, email) values (c, 'vtnc123@teste.com');
  assert (select display_name from public.profiles where id = c) = 'Aluno', 'e-mail ofensivo não impede a conta, mas não vira nome';
  insert into auth.users (id, email) values (d, null);
  assert (select display_name from public.profiles where id = d) = 'Aluno', 'sem nome e sem e-mail';
end $$;

-- Quem já tinha um nome antigo que hoje seria recusado.
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000aa', 'antigo@teste.com', '{"display_name":"Antigo"}');
alter table public.profiles disable trigger on_profile_name;
update public.profiles set display_name = 'vtnc antigo', username = 'vtnc_antigo' where id = '00000000-0000-0000-0000-0000000000aa';
alter table public.profiles enable trigger on_profile_name;
alter table public.ranking disable trigger on_ranking_name;
insert into public.ranking (user_id, nickname, state, category, xp) values ('00000000-0000-0000-0000-0000000000aa', 'vtnc antigo', 'SP', 'geral', 100);
alter table public.ranking enable trigger on_ranking_name;

select pg_temp.sou('00000000-0000-0000-0000-0000000000aa');
set local role authenticated;
do $$
declare me uuid := '00000000-0000-0000-0000-0000000000aa';
begin
  -- O nome antigo não atrapalha o resto.
  update public.profiles set display_name = display_name, username = username where id = me;
  assert public.set_my_username('vtnc_antigo') = 'ok', 'salvar o mesmo nome de usuário';
  assert public.join_ranking('vtnc antigo', 'RJ', 'geral', 150, 'raposa', 'nenhuma') = 150, 'somar XP com o apelido antigo';
  -- Nome novo ofensivo: recusado em todos os caminhos, inclusive direto na tabela.
  assert pg_temp.recusa($q$update public.profiles set display_name = 'v.t.n.c' where id = (select auth.uid())$q$), 'perfil direto';
  assert pg_temp.recusa($q$update public.profiles set username = 'fdp_10' where id = (select auth.uid())$q$), 'usuário direto';
  assert public.set_my_username('vtmnc') = 'ofensivo', 'nome de usuário';
  assert pg_temp.recusa($q$select public.join_ranking('vsf123', 'SP', 'geral', 1, 'raposa', 'nenhuma')$q$), 'apelido do ranking';
  -- Nome normal continua valendo.
  update public.profiles set display_name = 'Flávia dos Santos' where id = me;
  assert public.set_my_username('flavia.santos') = 'ok';
  assert public.join_ranking('Flavinha', 'SP', 'geral', 150, 'raposa', 'nenhuma') = 150;
  assert public.set_my_username('') = 'ok', 'apagar o nome de usuário';
end $$;
reset role;

-- As funções novas não podem ser chamadas pela API.
do $$
begin
  assert not has_function_privilege('anon', 'public.is_offensive_name(text)', 'execute') and not has_function_privilege('authenticated', 'public.is_offensive_name(text)', 'execute');
  assert not has_function_privilege('authenticated', 'public.check_profile_name()', 'execute') and not has_function_privilege('authenticated', 'public.check_ranking_name()', 'execute');
  assert has_function_privilege('authenticated', 'public.set_my_username(text)', 'execute') and not has_function_privilege('anon', 'public.set_my_username(text)', 'execute');
end $$;
rollback;
select 'tudo certo' as resultado;
