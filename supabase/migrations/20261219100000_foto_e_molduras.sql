-- Study Quest: foto de perfil com moderação e molduras ganhas (testador).
--
-- Foto: qualquer aluno com conta envia, ela fica "pendente" e só o próprio aluno e os moderadores veem.
-- Um moderador aprova ou recusa na tela Moderação do app. Só foto aprovada aparece para os colegas de turma.
-- Qualquer colega pode denunciar: a foto volta para "pendente" (some para os outros) até ser revista.
-- O arquivo fica no bucket privado "fotos", em <id da conta>/foto.jpg, já reduzido para 256 px e sem dados do celular.
--
-- Moderadores: depois de rodar este arquivo, no SQL Editor, com o e-mail de quem vai moderar:
--   insert into public.moderators (user_id) select id from auth.users where email = 'SEU_EMAIL_AQUI';

-- ── Moderadores ────────────────────────────────────────────────────────────
create table if not exists public.moderators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.moderators enable row level security; -- sem políticas: só as funções abaixo leem

create or replace function public.is_moderator()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moderators m where m.user_id = (select auth.uid()));
$$;

-- ── Fotos ──────────────────────────────────────────────────────────────────
create table if not exists public.profile_photos (
  user_id uuid primary key references auth.users (id) on delete cascade,
  path text not null,
  status text not null default 'pendente' check (status in ('pendente', 'aprovada', 'recusada')),
  reports integer not null default 0,
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null
);
alter table public.profile_photos enable row level security;

drop policy if exists "ver foto" on public.profile_photos;
create policy "ver foto" on public.profile_photos for select to authenticated
  using (user_id = (select auth.uid()) or status = 'aprovada' or (select public.is_moderator()));
grant select on public.profile_photos to authenticated;

create table if not exists public.photo_reports (
  photo_user uuid not null references auth.users (id) on delete cascade,
  reporter uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_user, reporter)
);
alter table public.photo_reports enable row level security; -- sem políticas

-- O aluno enviou (ou trocou) a foto: volta para pendente. Liberado para todos.
create or replace function public.submit_profile_photo()
returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'login'; end if;
  insert into public.profile_photos (user_id, path, status, reports, updated_at)
  values (me, me::text || '/foto.jpg', 'pendente', 0, now())
  on conflict (user_id) do update set status = 'pendente', reports = 0, updated_at = now(), reviewed_at = null, reviewed_by = null;
  delete from public.photo_reports r where r.photo_user = me;
  return 'pendente';
end;
$$;

create or replace function public.remove_profile_photo()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'login'; end if;
  delete from public.profile_photos p where p.user_id = me; -- o app apaga o arquivo pela API do Storage
end;
$$;

create or replace function public.moderate_profile_photo(p_user uuid, p_status text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator() then raise exception 'not_moderator'; end if;
  if p_status not in ('aprovada', 'recusada') then raise exception 'bad_status'; end if;
  update public.profile_photos p set status = p_status, reviewed_at = now(), reviewed_by = (select auth.uid()), reports = 0
   where p.user_id = p_user;
  delete from public.photo_reports r where r.photo_user = p_user;
end;
$$;

-- Denúncia de um colega: a foto sai do ar (pendente) até um moderador rever.
create or replace function public.report_profile_photo(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'login'; end if;
  if me = p_user then return; end if;
  insert into public.photo_reports (photo_user, reporter) values (p_user, me) on conflict do nothing;
  if found then
    update public.profile_photos p set status = 'pendente', reports = p.reports + 1 where p.user_id = p_user;
  end if;
end;
$$;

revoke all on function public.is_moderator() from public, anon;
revoke all on function public.submit_profile_photo() from public, anon;
revoke all on function public.remove_profile_photo() from public, anon;
revoke all on function public.moderate_profile_photo(uuid, text) from public, anon;
revoke all on function public.report_profile_photo(uuid) from public, anon;
grant execute on function public.is_moderator() to authenticated;
grant execute on function public.submit_profile_photo() to authenticated;
grant execute on function public.remove_profile_photo() to authenticated;
grant execute on function public.moderate_profile_photo(uuid, text) to authenticated;
grant execute on function public.report_profile_photo(uuid) to authenticated;

-- ── Arquivos das fotos (bucket privado, até 1 MB, só imagem) ───────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "fotos: enviar a minha" on storage.objects;
create policy "fotos: enviar a minha" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and name = (select auth.uid())::text || '/foto.jpg');
drop policy if exists "fotos: trocar a minha" on storage.objects;
create policy "fotos: trocar a minha" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and name = (select auth.uid())::text || '/foto.jpg');
drop policy if exists "fotos: apagar a minha" on storage.objects;
create policy "fotos: apagar a minha" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and name = (select auth.uid())::text || '/foto.jpg');
drop policy if exists "fotos: ver" on storage.objects;
create policy "fotos: ver" on storage.objects for select to authenticated
  using (
    bucket_id = 'fotos' and (
      name = (select auth.uid())::text || '/foto.jpg'
      or (select public.is_moderator())
      or exists (select 1 from public.profile_photos p where p.path = storage.objects.name and p.status = 'aprovada')
    )
  );

-- ── Molduras ganhas ────────────────────────────────────────────────────────
-- 'testador': quem ativou o Premium no checkout de teste (começo do Study Quest). Fica para sempre.
-- As molduras só aparecem enquanto a pessoa é Premium (o app e o ranking conferem).
create table if not exists public.user_badges (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge text not null check (badge in ('testador')),
  earned_at timestamptz not null default now(),
  primary key (user_id, badge)
);
alter table public.user_badges enable row level security;
drop policy if exists "ver minhas molduras" on public.user_badges;
create policy "ver minhas molduras" on public.user_badges for select to authenticated using (user_id = (select auth.uid()));
grant select on public.user_badges to authenticated;

-- Quem já ativou de graça antes deste arquivo também ganha.
insert into public.user_badges (user_id, badge)
select u.id, 'testador' from public.premium_access a join auth.users u on lower(u.email) = a.email
 where a.source = 'gratis'
on conflict do nothing;

-- Mesma função do checkout de teste, agora também dando a moldura de testador.
create or replace function public.claim_free_premium()
returns table (plan text, until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  me text;
  cfg public.premium_config;
begin
  select lower(u.email) into me from auth.users u where u.id = (select auth.uid());
  if me is null then raise exception 'login'; end if;
  select * into cfg from public.premium_config k where k.id;
  if not found or not cfg.free_enabled then raise exception 'free_off'; end if;
  if not exists (select 1 from public.premium_access a where a.email = me and a.until > now() and a.source <> 'gratis') then
    perform public.premium_grant(me, now() + make_interval(days => cfg.free_days), 'premium', 'gratis', 'gratis');
  end if;
  insert into public.user_badges (user_id, badge) values ((select auth.uid()), 'testador') on conflict do nothing;
  return query select a.plan, a.until from public.premium_access a where a.email = me;
end;
$$;
