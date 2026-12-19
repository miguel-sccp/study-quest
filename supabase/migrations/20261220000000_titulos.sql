-- Study Quest: títulos da conta para a saudação do app (dono, moderador, testador).
-- Dono: marque à mão no SQL Editor (o e-mail não fica no código):
--   update public.moderators set is_owner = true where user_id = (select id from auth.users where email = 'EMAIL_DO_DONO');
-- (Aplicada em 19/12 com o sim do Miguel; conta do dono já marcada.)

alter table public.moderators add column if not exists is_owner boolean not null default false;

-- Títulos da própria conta. Só lê dados de quem pergunta.
create or replace function public.my_titles()
returns table (owner boolean, moderator boolean, tester boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.is_owner from public.moderators m where m.user_id = (select auth.uid())), false),
         exists (select 1 from public.moderators m where m.user_id = (select auth.uid())),
         exists (select 1 from public.user_badges b where b.user_id = (select auth.uid()) and b.badge = 'testador');
$$;
revoke all on function public.my_titles() from public, anon;
grant execute on function public.my_titles() to authenticated;
