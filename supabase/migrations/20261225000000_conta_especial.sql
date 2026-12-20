-- Study Quest: conta especial (moldura de coração e saudação "Bem-vinda, princesa").
-- O e-mail da pessoa NUNCA fica no código. Fica no banco só o SHA-256 do e-mail em minúsculas,
-- inserido à mão no SQL Editor pelo dono:
--   insert into public.special_invites (email_sha256) values (encode(sha256(convert_to(lower(trim('EMAIL')), 'UTF8')), 'hex'));
-- Quando uma conta com esse e-mail é criada (ou passa a usar esse e-mail), ela ganha a marca 'especial' sozinha.
-- Só adiciona: não altera nem apaga dados que já existem.

create table if not exists public.special_invites (
  email_sha256 text primary key check (email_sha256 ~ '^[0-9a-f]{64}$'),
  badge text not null default 'especial' check (badge in ('especial')),
  created_at timestamptz not null default now()
);
alter table public.special_invites enable row level security;
revoke all on public.special_invites from public, anon, authenticated;

alter table public.user_badges drop constraint if exists user_badges_badge_check;
alter table public.user_badges add constraint user_badges_badge_check check (badge in ('testador', 'desde_inicio', 'especial'));

create or replace function public.grant_special_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null then
    insert into public.user_badges (user_id, badge)
    select new.id, i.badge from public.special_invites i
     where i.email_sha256 = encode(sha256(convert_to(lower(trim(new.email)), 'UTF8')), 'hex')
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.grant_special_invite() from public, anon, authenticated;

drop trigger if exists on_auth_user_special on auth.users;
create trigger on_auth_user_special
  after insert or update of email on auth.users
  for each row execute function public.grant_special_invite();

-- Títulos da própria conta, agora com "especial".
drop function if exists public.my_titles();
create function public.my_titles()
returns table (owner boolean, moderator boolean, tester boolean, special boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.is_owner from public.moderators m where m.user_id = (select auth.uid())), false),
         exists (select 1 from public.moderators m where m.user_id = (select auth.uid())),
         exists (select 1 from public.user_badges b where b.user_id = (select auth.uid()) and b.badge = 'testador'),
         exists (select 1 from public.user_badges b where b.user_id = (select auth.uid()) and b.badge = 'especial');
$$;
revoke all on function public.my_titles() from public, anon;
grant execute on function public.my_titles() to authenticated;

-- Ranking: a moldura de coração só vale para a conta especial (com ou sem Premium).
create or replace function public.join_ranking(p_nickname text, p_state text, p_category text, p_xp integer, p_avatar text, p_frame text)
returns integer
language plpgsql security definer set search_path = '' as $function$
declare
  me uuid := (select auth.uid());
  old public.ranking;
  allowed integer;
  frame text := p_frame;
begin
  if me is null then raise exception 'login'; end if;
  select * into old from public.ranking r where r.user_id = me;
  if found then
    allowed := old.xp + 3000 * greatest(1, ceil(extract(epoch from now() - old.updated_at) / 86400))::integer;
  else
    allowed := 200000;
  end if;
  if frame = 'coroa' then
    if not exists (select 1 from public.moderators m where m.user_id = me and m.is_owner) then frame := 'nenhuma'; end if;
  elsif frame = 'professor' then
    if public.premium_plan_for(me) is distinct from 'professor' then frame := 'nenhuma'; end if;
  elsif frame = 'coracao' then
    if not exists (select 1 from public.user_badges b where b.user_id = me and b.badge = 'especial') then frame := 'nenhuma'; end if;
  else
    if frame <> 'nenhuma' and public.premium_plan_for(me) is null then frame := 'nenhuma'; end if;
    if frame = 'explosiva' and not exists (select 1 from public.user_badges b where b.user_id = me and b.badge in ('testador', 'desde_inicio')) then frame := 'nenhuma'; end if;
  end if;
  insert into public.ranking as r (user_id, nickname, state, category, xp, avatar, frame)
  values (me, trim(p_nickname), upper(p_state), p_category, least(greatest(p_xp, 0), allowed), p_avatar, frame)
  on conflict (user_id) do update
    set nickname = excluded.nickname, state = excluded.state, category = excluded.category,
        xp = greatest(r.xp, least(excluded.xp, allowed)), avatar = excluded.avatar, frame = excluded.frame, updated_at = now()
  returning xp into allowed;
  return allowed;
end;
$function$;
