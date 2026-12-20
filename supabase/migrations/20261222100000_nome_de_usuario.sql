-- Study Quest: entrar com nome de usuário (além do e-mail).
-- * Cada conta pode escolher um nome de usuário único: 3 a 20 letras minúsculas, números, "_" ou ".".
-- * O e-mail nunca sai do servidor: a função "entrar" acha o e-mail pelo nome de usuário e faz o login lá.
-- * Limite de tentativas erradas por nome de usuário (10 a cada 15 minutos).
-- Só adiciona uma coluna vazia (nenhum dado existente muda).

alter table public.profiles add column if not exists username text;
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check check (username is null or username ~ '^[a-z0-9_.]{3,20}$');
create unique index if not exists profiles_username_key on public.profiles (username);

create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  username text not null,
  at timestamptz not null default now()
);
create index if not exists login_attempts_user_at on public.login_attempts (username, at desc);
alter table public.login_attempts enable row level security; -- sem políticas
revoke all on public.login_attempts from public, anon, authenticated;

-- Nome de usuário da própria conta.
create or replace function public.my_username()
returns text
language sql stable security definer set search_path = '' as $$
  select p.username from public.profiles p where p.id = (select auth.uid());
$$;

-- Escolher ou trocar o nome de usuário. Devolve 'ok', 'invalido' ou 'em_uso'. Vazio apaga.
create or replace function public.set_my_username(p_username text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  u text := lower(trim(coalesce(p_username, '')));
  me uuid := (select auth.uid());
begin
  if me is null then return 'login'; end if;
  if u = '' then
    update public.profiles set username = null where id = me;
    return 'ok';
  end if;
  if u !~ '^[a-z0-9_.]{3,20}$' then return 'invalido'; end if;
  if exists (select 1 from public.profiles p where p.username = u and p.id <> me) then return 'em_uso'; end if;
  update public.profiles set username = u where id = me;
  return 'ok';
exception when unique_violation then
  return 'em_uso';
end;
$$;

-- Só o servidor (função "entrar"): e-mail da conta com esse nome de usuário, respeitando o limite de tentativas.
-- Devolve null quando não existe ou quando passou do limite (o motivo vai em p_status).
create or replace function public.email_for_login(p_username text)
returns table (email text, status text)
language plpgsql security definer set search_path = '' as $$
declare
  u text := lower(trim(coalesce(p_username, '')));
begin
  if (select count(*) from public.login_attempts a where a.username = u and a.at > now() - interval '15 minutes') >= 10 then
    return query select null::text, 'limite'::text;
    return;
  end if;
  return query select lower(au.email)::text, 'ok'::text
    from public.profiles p join auth.users au on au.id = p.id
   where p.username = u;
  if not found then
    return query select null::text, 'nao_encontrado'::text;
  end if;
end;
$$;

create or replace function public.record_login_failure(p_username text)
returns void
language sql security definer set search_path = '' as $$
  insert into public.login_attempts (username) values (left(lower(trim(coalesce(p_username, ''))), 40));
  delete from public.login_attempts where at < now() - interval '1 day';
$$;

revoke all on function public.my_username() from public, anon;
revoke all on function public.set_my_username(text) from public, anon;
revoke all on function public.email_for_login(text) from public, anon, authenticated;
revoke all on function public.record_login_failure(text) from public, anon, authenticated;
grant execute on function public.my_username() to authenticated;
grant execute on function public.set_my_username(text) to authenticated;
grant execute on function public.email_for_login(text) to service_role;
grant execute on function public.record_login_failure(text) to service_role;
