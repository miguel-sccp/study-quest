-- Study Quest: ranking de XP, nacional e por estado, com filtro por categoria (área do ENEM que a pessoa escolhe).
-- Entrar no ranking é opcional: o aluno escolhe um apelido (não o nome), o estado e a categoria.
-- Aparece: apelido, estado, categoria, XP, avatar/moldura e a foto de perfil só se ela já foi APROVADA na moderação.
-- O XP é calculado no aparelho, então o servidor limita saltos (ver join_ranking) para dificultar trapaça.
-- Requer 20261219100000_foto_e_molduras.sql (fotos e molduras).

create table if not exists public.ranking (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 2 and 24),
  state text not null check (state in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
  category text not null check (category in ('linguagens', 'matematica', 'natureza', 'humanas', 'redacao', 'geral')),
  xp integer not null default 0 check (xp >= 0),
  avatar text not null default 'raposa' check (char_length(avatar) <= 20),
  frame text not null default 'nenhuma' check (frame in ('nenhuma', 'dourada', 'explosiva', 'explosiva-30')),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ranking enable row level security;
drop policy if exists "ver ranking" on public.ranking;
create policy "ver ranking" on public.ranking for select to authenticated using (true);
grant select on public.ranking to authenticated;
create index if not exists ranking_xp on public.ranking (xp desc);
create index if not exists ranking_state_xp on public.ranking (state, xp desc);

-- Entra no ranking ou atualiza (apelido, estado, categoria, XP, avatar, moldura).
-- XP: na primeira vez até 200.000; depois sobe no máximo 3.000 por dia desde a última atualização.
create or replace function public.join_ranking(p_nickname text, p_state text, p_category text, p_xp integer, p_avatar text, p_frame text)
returns integer
language plpgsql security definer set search_path = '' as $$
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
  -- Moldura só no Premium, e só se a pessoa tem direito (a de 30 dias é contada no aparelho).
  if frame <> 'nenhuma' and public.premium_plan_for(me) is null then frame := 'nenhuma'; end if;
  if frame = 'explosiva' and not exists (select 1 from public.user_badges b where b.user_id = me and b.badge = 'testador') then frame := 'nenhuma'; end if;
  insert into public.ranking as r (user_id, nickname, state, category, xp, avatar, frame)
  values (me, trim(p_nickname), upper(p_state), p_category, least(greatest(p_xp, 0), allowed), p_avatar, frame)
  on conflict (user_id) do update
    set nickname = excluded.nickname, state = excluded.state, category = excluded.category,
        xp = greatest(r.xp, least(excluded.xp, allowed)), avatar = excluded.avatar, frame = excluded.frame, updated_at = now()
  returning xp into allowed;
  return allowed;
end;
$$;

create or replace function public.leave_ranking()
returns void
language sql security definer set search_path = '' as $$
  delete from public.ranking r where r.user_id = (select auth.uid());
$$;

-- Top do ranking. p_state null = nacional; p_category null = todas as categorias.
-- photo_path só vem quando a foto está aprovada.
create or replace function public.ranking_top(p_state text default null, p_category text default null, p_limit integer default 100)
returns table (pos bigint, user_id uuid, nickname text, state text, category text, xp integer, avatar text, frame text, photo_path text, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by r.xp desc) as pos, r.user_id, r.nickname, r.state, r.category, r.xp, r.avatar, r.frame,
         p.path as photo_path, r.user_id = (select auth.uid()) as is_me
    from public.ranking r
    left join public.profile_photos p on p.user_id = r.user_id and p.status = 'aprovada'
   where (p_state is null or r.state = upper(p_state)) and (p_category is null or r.category = p_category)
   order by r.xp desc, r.joined_at
   limit least(greatest(p_limit, 1), 200);
$$;

revoke all on function public.join_ranking(text, text, text, integer, text, text) from public, anon;
revoke all on function public.leave_ranking() from public, anon;
revoke all on function public.ranking_top(text, text, integer) from public, anon;
grant execute on function public.join_ranking(text, text, text, integer, text, text) to authenticated;
grant execute on function public.leave_ranking() to authenticated;
grant execute on function public.ranking_top(text, text, integer) to authenticated;
