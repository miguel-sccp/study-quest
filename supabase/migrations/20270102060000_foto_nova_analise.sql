-- Foto de perfil decidida só pela IA: quem teve a foto recusada pode pedir uma nova análise, uma vez por foto.
-- LGPD art. 20 (revisão de decisão automatizada) e Lei 15.211/2025 art. 30 (aviso, motivo e recurso).
-- Só acrescenta uma coluna vazia e funções; não muda nenhuma foto que já existe.

alter table public.profile_photos add column if not exists contested_at timestamptz;

-- Começa a análise: diz o que a função pode olhar agora. Foto já decidida só volta para a IA pela nova análise.
create or replace function public.start_photo_review(p_user uuid, p_contest boolean) returns text
language plpgsql security definer set search_path to ''
as $$
declare
  s text;
begin
  if p_contest then
    update public.profile_photos p set contested_at = now()
     where p.user_id = p_user and p.status = 'recusada' and p.contested_at is null;
    if found then return 'contestar'; end if;
  end if;
  select p.status into s from public.profile_photos p where p.user_id = p_user;
  return case when s = 'pendente' then 'analisar' else s end;
end;
$$;

-- Resposta da nova análise. Aprovou: a foto volta e as denúncias antigas zeram. A IA falhou: o pedido volta a valer.
create or replace function public.ai_contest_photo(p_user uuid, p_status text, p_verdict text, p_version text) returns text
language plpgsql security definer set search_path to ''
as $$
declare
  v text;
  result text;
begin
  if p_status not in ('aprovada', 'recusada', 'pendente') then raise exception 'bad_status'; end if;
  select o.version into v from storage.objects o where o.bucket_id = 'fotos' and o.name = p_user::text || '/foto.jpg' for update;
  if p_status = 'pendente' or p_version is null or v is distinct from p_version then
    update public.profile_photos p set contested_at = null where p.user_id = p_user and p.status = 'recusada';
  else
    update public.profile_photos p
       set status = p_status, ai_verdict = left(p_verdict, 200),
           flagged = p.flagged and p_status <> 'aprovada', reports = case when p_status = 'aprovada' then 0 else p.reports end
     where p.user_id = p_user and p.status = 'recusada' and p.contested_at is not null;
    if found and p_status = 'aprovada' then delete from public.photo_reports r where r.photo_user = p_user; end if;
  end if;
  select p.status into result from public.profile_photos p where p.user_id = p_user;
  return result;
end;
$$;

-- Foto nova: tudo recomeça, inclusive o direito à nova análise.
create or replace function public.submit_profile_photo() returns text
language plpgsql security definer set search_path to ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'login'; end if;
  insert into public.profile_photos (user_id, path, status, reports, updated_at)
  values (me, me::text || '/foto.jpg', 'pendente', 0, now())
  on conflict (user_id) do update set status = 'pendente', reports = 0, flagged = false, ai_verdict = null, contested_at = null,
    updated_at = now(), reviewed_at = null, reviewed_by = null;
  delete from public.photo_reports r where r.photo_user = me;
  return 'pendente';
end;
$$;

revoke all on function public.start_photo_review(uuid, boolean) from public, anon, authenticated;
revoke all on function public.ai_contest_photo(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.start_photo_review(uuid, boolean) to service_role;
grant execute on function public.ai_contest_photo(uuid, text, text, text) to service_role;
revoke all on function public.submit_profile_photo() from public, anon;
grant execute on function public.submit_profile_photo() to authenticated;
