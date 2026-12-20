-- Study Quest: marca "desde o início" para quem criou conta antes do lançamento oficial (1.0.0).
-- AINDA NÃO APLICADA. Aplicar só com o sim do Miguel, perto da 1.0.0.
-- Este arquivo só prepara o banco; NÃO marca ninguém.
--
-- No lançamento da 1.0.0, com o sim dele, marcar as contas criadas antes (troque a data):
--   insert into public.user_badges (user_id, badge)
--   select id, 'desde_inicio' from auth.users where created_at < 'AAAA-MM-DD HH:MM:SS-03'
--   on conflict do nothing;

alter table public.user_badges drop constraint if exists user_badges_badge_check;
alter table public.user_badges add constraint user_badges_badge_check check (badge in ('testador', 'desde_inicio', 'especial'));

-- Títulos da própria conta, agora com "desde o início" (founder). Mantém "especial" (20261225000000_conta_especial.sql).
drop function if exists public.my_titles();
create function public.my_titles()
returns table (owner boolean, moderator boolean, tester boolean, founder boolean, special boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.is_owner from public.moderators m where m.user_id = (select auth.uid())), false),
         exists (select 1 from public.moderators m where m.user_id = (select auth.uid())),
         exists (select 1 from public.user_badges b where b.user_id = (select auth.uid()) and b.badge = 'testador'),
         exists (select 1 from public.user_badges b where b.user_id = (select auth.uid()) and b.badge = 'desde_inicio'),
         exists (select 1 from public.user_badges b where b.user_id = (select auth.uid()) and b.badge = 'especial');
$$;
revoke all on function public.my_titles() from public, anon;
grant execute on function public.my_titles() to authenticated;
