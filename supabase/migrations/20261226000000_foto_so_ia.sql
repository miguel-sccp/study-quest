-- Study Quest: a foto de perfil é decidida só pela IA (sem fila para o dono).
-- 1) Com 10 denúncias graves (nudez, nazismo ou racismo) de pessoas diferentes, a foto é recusada na hora
--    (some para todos); a pessoa pode mandar outra foto.
-- 2) A IA não rebaixa uma foto já decidida para "pendente" quando falha; o erro fica em ai_verdict.
-- Só troca funções: não altera nem apaga dados que já existem.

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
    update public.profile_photos p set status = 'recusada', flagged = true where p.user_id = p_user;
  end if;
end;
$$;

create or replace function public.ai_review_photo(p_user uuid, p_status text, p_verdict text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  result text;
begin
  if p_status not in ('aprovada', 'recusada', 'pendente') then raise exception 'bad_status'; end if;
  update public.profile_photos p
     set status = case
           when p.flagged then p.status
           when p_status = 'pendente' and p.status <> 'pendente' then p.status
           else p_status end,
         ai_verdict = left(p_verdict, 200)
   where p.user_id = p_user
  returning status into result;
  return result;
end;
$$;

revoke all on function public.report_profile_photo(uuid, text) from public, anon;
revoke all on function public.ai_review_photo(uuid, text, text) from public, anon, authenticated;
grant execute on function public.report_profile_photo(uuid, text) to authenticated;
grant execute on function public.ai_review_photo(uuid, text, text) to service_role;
