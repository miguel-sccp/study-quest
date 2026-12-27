-- Study Quest: achar amigos pelo nome (só quem deixou).
--
-- Desligado para todo mundo. A pessoa liga em Amigos ("Deixar me acharem pelo nome"), e o app avisa que
-- é só para quem tem 12 anos ou mais. Quem procura vê nome e nome de usuário, e o pedido ainda precisa ser aceito.
-- A busca não lista ninguém sozinha: pede 3 letras, devolve até 8 pessoas e tem limite por dia.
-- Só acrescenta: duas tabelas novas e três funções. Nenhum dado existente é apagado ou alterado.

create table if not exists public.friend_search_optin (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.friend_search_optin enable row level security; -- sem políticas: só as funções abaixo
revoke all on public.friend_search_optin from public, anon, authenticated;

create table if not exists public.friend_search_use (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  n integer not null default 0,
  primary key (user_id, day)
);
alter table public.friend_search_use enable row level security; -- sem políticas
revoke all on public.friend_search_use from public, anon, authenticated;

create or replace function public.my_friend_search()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friend_search_optin o where o.user_id = (select auth.uid()));
$$;

create or replace function public.set_friend_search(p_on boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'login'; end if;
  if p_on then insert into public.friend_search_optin (user_id) values (me) on conflict do nothing;
  else delete from public.friend_search_optin where user_id = me; end if;
end;
$$;

create or replace function public.search_friends(p_name text)
returns table (display_name text, username text)
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  q text := lower(trim(coalesce(p_name, '')));
  used integer;
begin
  if me is null then raise exception 'login'; end if;
  -- % e _ são curingas do LIKE: saem, para ninguém listar todo mundo.
  q := replace(replace(replace(q, '\', ''), '%', ''), '_', '');
  if char_length(q) < 3 then return; end if;
  insert into public.friend_search_use as u (user_id, day, n) values (me, current_date, 1)
    on conflict (user_id, day) do update set n = u.n + 1 returning u.n into used;
  if used > 40 then raise exception 'search_limit'; end if;
  return query
    select p.display_name, p.username
      from public.friend_search_optin o
      join public.profiles p on p.id = o.user_id
     where p.id <> me and p.username is not null
       and (lower(p.display_name) like q || '%' or lower(p.display_name) like '% ' || q || '%')
     order by p.display_name
     limit 8;
end;
$$;

revoke all on function public.my_friend_search(), public.set_friend_search(boolean), public.search_friends(text) from public, anon;
grant execute on function public.my_friend_search(), public.set_friend_search(boolean), public.search_friends(text) to authenticated;
