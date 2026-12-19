-- Study Quest: moderação das fotos por IA e denúncias com motivo.
--
-- 1) Toda foto nova fica "pendente" (escondida). O app chama a função "moderar-foto", que manda a foto para uma
--    IA de moderação (Llama Guard 4 no Groq, com a chave do segredo GROQ_MODERACAO_KEY). Segura = aprovada;
--    imprópria = recusada. Se a IA não responder ou faltar a chave, a foto continua pendente (escondida).
-- 2) Denúncia tem motivo: nudez, nazismo, racismo ou outro. Quando 10 pessoas diferentes denunciam a mesma foto
--    por nudez, nazismo ou racismo, ela some na hora e vai para a fila do dono do app (tela Moderação), mesmo
--    que a IA tenha aprovado. O dono decide tirar (recusar) ou deixar (aprovar).
-- 3) Para o dono ver a fila, a conta dele precisa estar em public.moderators:
--      insert into public.moderators (user_id) select id from auth.users where email = 'EMAIL_DO_DONO';

alter table public.photo_reports add column if not exists reason text not null default 'outro'
  check (reason in ('nudez', 'nazismo', 'racismo', 'outro'));
alter table public.profile_photos add column if not exists flagged boolean not null default false;
alter table public.profile_photos add column if not exists ai_verdict text;

-- Denúncia: conta 1 por pessoa. Com 10 denúncias graves (nudez/nazismo/racismo), esconde e manda para o dono.
drop function if exists public.report_profile_photo(uuid);
create or replace function public.report_profile_photo(p_user uuid, p_reason text default 'outro')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  serious integer;
begin
  if me is null then raise exception 'login'; end if;
  if me = p_user then return; end if;
  if p_reason not in ('nudez', 'nazismo', 'racismo', 'outro') then raise exception 'bad_reason'; end if;
  insert into public.photo_reports (photo_user, reporter, reason) values (p_user, me, p_reason)
  on conflict (photo_user, reporter) do update set reason = excluded.reason, created_at = now();
  select count(*) into serious from public.photo_reports r where r.photo_user = p_user and r.reason <> 'outro';
  update public.profile_photos p set reports = (select count(*) from public.photo_reports r where r.photo_user = p_user)
   where p.user_id = p_user;
  if serious >= 10 then
    update public.profile_photos p set status = 'pendente', flagged = true where p.user_id = p_user;
  end if;
end;
$$;

-- Envio de foto nova: volta para pendente e limpa o histórico de denúncias e da IA.
create or replace function public.submit_profile_photo()
returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'login'; end if;
  insert into public.profile_photos (user_id, path, status, reports, updated_at)
  values (me, me::text || '/foto.jpg', 'pendente', 0, now())
  on conflict (user_id) do update set status = 'pendente', reports = 0, flagged = false, ai_verdict = null,
    updated_at = now(), reviewed_at = null, reviewed_by = null;
  delete from public.photo_reports r where r.photo_user = me;
  return 'pendente';
end;
$$;

-- Decisão do dono: também tira a marca de "denunciada".
create or replace function public.moderate_profile_photo(p_user uuid, p_status text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_moderator() then raise exception 'not_moderator'; end if;
  if p_status not in ('aprovada', 'recusada') then raise exception 'bad_status'; end if;
  update public.profile_photos p set status = p_status, flagged = false, reviewed_at = now(), reviewed_by = (select auth.uid()), reports = 0
   where p.user_id = p_user;
  delete from public.photo_reports r where r.photo_user = p_user;
end;
$$;

-- Usada só pela função "moderar-foto" (chave de serviço). Não mexe em foto denunciada (essa é do dono).
create or replace function public.ai_review_photo(p_user uuid, p_status text, p_verdict text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  result text;
begin
  if p_status not in ('aprovada', 'recusada', 'pendente') then raise exception 'bad_status'; end if;
  update public.profile_photos p set status = case when p.flagged then p.status else p_status end, ai_verdict = left(p_verdict, 200)
   where p.user_id = p_user
  returning status into result;
  return result;
end;
$$;

-- Fila do dono: denúncias por motivo.
create or replace function public.photo_report_counts()
returns table (photo_user uuid, nudez bigint, nazismo bigint, racismo bigint, outro bigint)
language sql stable security definer set search_path = '' as $$
  select r.photo_user,
         count(*) filter (where r.reason = 'nudez'), count(*) filter (where r.reason = 'nazismo'),
         count(*) filter (where r.reason = 'racismo'), count(*) filter (where r.reason = 'outro')
    from public.photo_reports r
   where public.is_moderator()
   group by r.photo_user;
$$;

revoke all on function public.report_profile_photo(uuid, text) from public, anon;
revoke all on function public.ai_review_photo(uuid, text, text) from public, anon, authenticated;
revoke all on function public.photo_report_counts() from public, anon;
grant execute on function public.report_profile_photo(uuid, text) to authenticated;
grant execute on function public.ai_review_photo(uuid, text, text) to service_role;
grant execute on function public.photo_report_counts() to authenticated;
