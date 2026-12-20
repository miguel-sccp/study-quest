-- Study Quest: amigos e desafio semanal.
-- * Amizade por nome de usuário, com pedido e aceite (ninguém vira amigo sem aceitar).
-- * Desafio da semana: entre você e seus amigos, quem fizer mais XP de segunda a domingo (horário de Brasília).
-- * O XP da semana é contado no aparelho; o servidor limita a 3.000 por dia da semana que já passou.
-- Tabelas novas e vazias (nenhum dado existente muda).

create table if not exists public.friendships (
  requester uuid not null references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pendente' check (status in ('pendente', 'aceito')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create index if not exists friendships_addressee on public.friendships (addressee);
alter table public.friendships enable row level security; -- sem políticas: só as funções abaixo
revoke all on public.friendships from public, anon, authenticated;

create table if not exists public.weekly_xp (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null,
  xp integer not null default 0 check (xp >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
alter table public.weekly_xp enable row level security; -- sem políticas
revoke all on public.weekly_xp from public, anon, authenticated;

create or replace function public.current_week_start()
returns date
language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'America/Sao_Paulo')::date;
$$;

-- Manda um pedido de amizade pelo nome de usuário. Se a outra pessoa já tinha pedido, vira amizade.
-- Devolve: enviado, aceito, ja_amigos, ja_enviado, nao_encontrado, voce_mesmo, limite, login.
create or replace function public.add_friend(p_username text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  other uuid;
  f public.friendships;
begin
  if me is null then return 'login'; end if;
  select p.id into other from public.profiles p where p.username = lower(trim(coalesce(p_username, '')));
  if other is null then return 'nao_encontrado'; end if;
  if other = me then return 'voce_mesmo'; end if;
  select * into f from public.friendships x
   where (x.requester = me and x.addressee = other) or (x.requester = other and x.addressee = me);
  if found then
    if f.status = 'aceito' then return 'ja_amigos'; end if;
    if f.requester = me then return 'ja_enviado'; end if;
    update public.friendships set status = 'aceito' where requester = other and addressee = me;
    return 'aceito';
  end if;
  if (select count(*) from public.friendships x where x.requester = me or x.addressee = me) >= 200
     or (select count(*) from public.friendships x where x.requester = me and x.status = 'pendente' and x.created_at > now() - interval '1 day') >= 30 then
    return 'limite';
  end if;
  insert into public.friendships (requester, addressee) values (me, other);
  return 'enviado';
end;
$$;

-- Aceitar ou recusar um pedido recebido.
create or replace function public.answer_friend(p_user uuid, p_accept boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'login'; end if;
  if p_accept then
    update public.friendships set status = 'aceito' where requester = p_user and addressee = me and status = 'pendente';
  else
    delete from public.friendships where requester = p_user and addressee = me and status = 'pendente';
  end if;
end;
$$;

-- Desfazer amizade ou cancelar um pedido enviado.
create or replace function public.remove_friend(p_user uuid)
returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships
   where (requester = (select auth.uid()) and addressee = p_user) or (requester = p_user and addressee = (select auth.uid()));
$$;

-- O app manda o XP feito desde segunda. Nunca diminui na mesma semana e tem teto por dia.
create or replace function public.report_week_xp(p_xp integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  wk date := public.current_week_start();
  days integer := ((now() at time zone 'America/Sao_Paulo')::date - wk) + 1;
  v integer := least(greatest(coalesce(p_xp, 0), 0), 3000 * days);
begin
  if me is null then raise exception 'login'; end if;
  insert into public.weekly_xp as w (user_id, week_start, xp) values (me, wk, v)
  on conflict (user_id, week_start) do update set xp = greatest(w.xp, excluded.xp), updated_at = now()
  returning xp into v;
  return v;
end;
$$;

-- Tudo da tela de amigos: você, seus amigos e os pedidos, com o XP desta semana e da passada.
-- status: eu, amigo, recebido (pedido para você), enviado (seu pedido esperando).
create or replace function public.friends_overview()
returns table (user_id uuid, display_name text, username text, status text, week_xp integer, last_week_xp integer)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id),
  people as (
    select m.id as uid, 'eu'::text as st from me m
    union all
    select case when f.requester = m.id then f.addressee else f.requester end,
           case when f.status = 'aceito' then 'amigo' when f.addressee = m.id then 'recebido' else 'enviado' end
      from public.friendships f, me m
     where m.id is not null and (f.requester = m.id or f.addressee = m.id)
  )
  select x.uid, coalesce(p.display_name, ''), p.username, x.st,
         case when x.st in ('eu', 'amigo') then coalesce(w.xp, 0) else 0 end,
         case when x.st in ('eu', 'amigo') then coalesce(lw.xp, 0) else 0 end
    from people x
    left join public.profiles p on p.id = x.uid
    left join public.weekly_xp w on w.user_id = x.uid and w.week_start = public.current_week_start()
    left join public.weekly_xp lw on lw.user_id = x.uid and lw.week_start = public.current_week_start() - 7
   where x.uid is not null;
$$;

revoke all on function public.current_week_start() from public, anon;
revoke all on function public.add_friend(text) from public, anon;
revoke all on function public.answer_friend(uuid, boolean) from public, anon;
revoke all on function public.remove_friend(uuid) from public, anon;
revoke all on function public.report_week_xp(integer) from public, anon;
revoke all on function public.friends_overview() from public, anon;
grant execute on function public.current_week_start() to authenticated;
grant execute on function public.add_friend(text) to authenticated;
grant execute on function public.answer_friend(uuid, boolean) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.report_week_xp(integer) to authenticated;
grant execute on function public.friends_overview() to authenticated;
