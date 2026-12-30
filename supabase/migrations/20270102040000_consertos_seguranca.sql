-- Consertos de segurança de 30/12/2026. Já aplicado no banco de verdade.

-- 1) Foto trocada depois de aprovada volta para "pendente" (some para os outros até passar de novo pela moderação).
create or replace function public.photo_file_changed() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  if new.bucket_id = 'fotos' and (tg_op = 'INSERT' or new.version is distinct from old.version or new.metadata is distinct from old.metadata) then
    update public.profile_photos p
       set status = 'pendente', ai_verdict = null, updated_at = now(), reviewed_at = null, reviewed_by = null
     where p.path = new.name and p.status = 'aprovada';
  end if;
  return null;
end $f$;
revoke all on function public.photo_file_changed() from public, anon, authenticated;
drop trigger if exists on_photo_file_changed on storage.objects;
create trigger on_photo_file_changed after insert or update on storage.objects
  for each row execute function public.photo_file_changed();

-- 2) Frases do gatinho: a função do servidor não conseguia guardar a lista do dia, então chamava a IA toda vez.
grant select, insert on public.cat_phrases to service_role;

-- 3) No máximo 100 trilhas publicadas por turma (hoje não tem limite e dá para encher o banco).
create or replace function public.class_tracks_limit() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  perform 1 from public.classes c where c.id = new.class_id for update;
  if (select count(*) from public.class_tracks x where x.class_id = new.class_id) >= 100 then
    raise exception 'too_many_tracks';
  end if;
  return new;
end $f$;
revoke all on function public.class_tracks_limit() from public, anon, authenticated;
drop trigger if exists on_class_track_limit on public.class_tracks;
create trigger on_class_track_limit before insert on public.class_tracks
  for each row execute function public.class_tracks_limit();

-- 4) Pedido de amizade enviado: o nome da pessoa só aparece depois que ela aceita (até lá, só o @usuário).
create or replace function public.friends_overview()
returns table(user_id uuid, display_name text, username text, status text, week_xp integer, last_week_xp integer)
language sql stable security definer set search_path to '' as $f$
  with me as (select (select auth.uid()) as id),
  people as (
    select m.id as uid, 'eu'::text as st from me m
    union all
    select case when f.requester = m.id then f.addressee else f.requester end,
           case when f.status = 'aceito' then 'amigo' when f.addressee = m.id then 'recebido' else 'enviado' end
      from public.friendships f, me m
     where m.id is not null and (f.requester = m.id or f.addressee = m.id)
  )
  select x.uid, case when x.st = 'enviado' and p.username is not null then '' else coalesce(p.display_name, '') end, p.username, x.st,
         case when x.st in ('eu', 'amigo') then coalesce(w.xp, 0) else 0 end,
         case when x.st in ('eu', 'amigo') then coalesce(lw.xp, 0) else 0 end
    from people x
    left join public.profiles p on p.id = x.uid
    left join public.weekly_xp w on w.user_id = x.uid and w.week_start = public.current_week_start()
    left join public.weekly_xp lw on lw.user_id = x.uid and lw.week_start = public.current_week_start() - 7
   where x.uid is not null;
$f$;
