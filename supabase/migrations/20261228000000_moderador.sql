-- Study Quest: dono e moderadores.
--
-- * Dono (moderators.is_owner): manda em tudo. Troca o plano de QUALQUER conta (grátis, Premium, Professor)
--   e decide quem é moderador (adiciona e tira pelo app, na tela Moderação).
-- * Moderador (linha em public.moderators): troca só o PRÓPRIO plano, sem pagar, e vê as questões reportadas
--   (e a fila de fotos que já existia).
-- * Todo mundo o servidor confere: quem não é moderador recebe o erro not_moderator, quem não é dono not_owner.
--
-- O plano continua em premium_access (um por e-mail). A troca grava source = 'moderador' e vale por 100 anos;
-- "grátis" tira a linha. Antes de cada troca, o que havia fica guardado em plan_changes (dá para desfazer à mão).
-- Só acrescenta: nenhum dado existente é apagado ou alterado por este arquivo.

alter table public.premium_access drop constraint if exists premium_access_source_check;
alter table public.premium_access add constraint premium_access_source_check
  check (source in ('kiwify', 'codigo', 'gratis', 'moderador'));

-- Histórico das trocas (quem trocou, de quem, o que havia antes e o novo plano).
create table if not exists public.plan_changes (
  id bigint generated always as identity primary key,
  actor uuid references auth.users (id) on delete set null,
  target_email text not null,
  old_plan text,
  old_until timestamptz,
  old_source text,
  old_ref text,
  new_plan text not null check (new_plan in ('gratis', 'premium', 'professor')),
  created_at timestamptz not null default now()
);
create index if not exists plan_changes_target on public.plan_changes (target_email, created_at desc);
alter table public.plan_changes enable row level security; -- sem políticas: só as funções
revoke all on public.plan_changes from public, anon, authenticated;

-- Questões reportadas: o moderador marca como revista.
alter table public.question_reports add column if not exists reviewed_at timestamptz;
alter table public.question_reports add column if not exists reviewed_by uuid references auth.users (id) on delete set null;

create or replace function public.is_owner()
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.is_owner from public.moderators m where m.user_id = (select auth.uid())), false);
$$;

-- Troca o plano de um e-mail (uso interno). 'gratis' tira a linha; os outros valem por 100 anos.
create or replace function public.staff_apply_plan(p_email text, p_plan text)
returns table (plan text, until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  e text := lower(trim(p_email));
  old public.premium_access;
begin
  if p_plan not in ('gratis', 'premium', 'professor') then raise exception 'bad_plan'; end if;
  select * into old from public.premium_access a where a.email = e for update;
  insert into public.plan_changes (actor, target_email, old_plan, old_until, old_source, old_ref, new_plan)
  values ((select auth.uid()), e, old.plan, old.until, old.source, old.ref, p_plan);
  if p_plan = 'gratis' then
    delete from public.premium_access a where a.email = e;
    return query select null::text, null::timestamptz;
    return;
  end if;
  insert into public.premium_access as a (email, plan, until, source, ref)
  values (e, p_plan, now() + interval '100 years', 'moderador', 'moderador')
  on conflict (email) do update
    set plan = excluded.plan, until = excluded.until, source = 'moderador', ref = 'moderador', updated_at = now();
  return query select a.plan, a.until from public.premium_access a where a.email = e;
end;
$$;

-- Moderador (ou dono) troca o PRÓPRIO plano. Erros: login, not_moderator, bad_plan.
create or replace function public.set_my_plan(p_plan text)
returns table (plan text, until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e text;
begin
  if me is null then raise exception 'login'; end if;
  if not exists (select 1 from public.moderators m where m.user_id = me) then raise exception 'not_moderator'; end if;
  select lower(u.email) into e from auth.users u where u.id = me;
  if e is null then raise exception 'login'; end if;
  return query select * from public.staff_apply_plan(e, p_plan);
end;
$$;

-- Acha uma conta pelo nome de usuário (com ou sem @) ou pelo e-mail. Uso interno.
create or replace function public.staff_find_account(p_query text)
returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.id from public.profiles p where p.username = lower(ltrim(trim(p_query), '@'))),
    (select u.id from auth.users u where lower(u.email) = lower(trim(p_query)) limit 1)
  );
$$;

-- Dono: vê o plano e o papel de uma conta antes de mexer. Erros: login, not_owner, not_found.
create or replace function public.owner_lookup_account(p_query text)
returns table (user_id uuid, username text, display_name text, email text, plan text, until timestamptz, source text, moderator boolean, owner boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid;
begin
  if (select auth.uid()) is null then raise exception 'login'; end if;
  if not public.is_owner() then raise exception 'not_owner'; end if;
  uid := public.staff_find_account(p_query);
  if uid is null then raise exception 'not_found'; end if;
  return query
  select u.id, p.username, p.display_name, lower(u.email)::text, a.plan,
         a.until, a.source, m.user_id is not null, coalesce(m.is_owner, false)
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.premium_access a on a.email = lower(u.email) and a.until > now()
    left join public.moderators m on m.user_id = u.id
   where u.id = uid;
end;
$$;

-- Dono troca o plano de qualquer conta. Erros: login, not_owner, not_found, bad_plan.
create or replace function public.owner_set_plan(p_user uuid, p_plan text)
returns table (plan text, until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  e text;
begin
  if (select auth.uid()) is null then raise exception 'login'; end if;
  if not public.is_owner() then raise exception 'not_owner'; end if;
  select lower(u.email) into e from auth.users u where u.id = p_user;
  if e is null then raise exception 'not_found'; end if;
  return query select * from public.staff_apply_plan(e, p_plan);
end;
$$;

-- Dono: lista, adiciona e tira moderadores. O dono não pode se tirar.
create or replace function public.owner_list_moderators()
returns table (user_id uuid, username text, display_name text, owner boolean, since timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'login'; end if;
  if not public.is_owner() then raise exception 'not_owner'; end if;
  return query
  select m.user_id, p.username, p.display_name, m.is_owner, m.created_at
    from public.moderators m left join public.profiles p on p.id = m.user_id
   order by m.is_owner desc, m.created_at;
end;
$$;

create or replace function public.owner_add_moderator(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'login'; end if;
  if not public.is_owner() then raise exception 'not_owner'; end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'not_found'; end if;
  insert into public.moderators (user_id) values (p_user) on conflict (user_id) do nothing;
end;
$$;

create or replace function public.owner_remove_moderator(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'login'; end if;
  if not public.is_owner() then raise exception 'not_owner'; end if;
  if exists (select 1 from public.moderators m where m.user_id = p_user and m.is_owner) then raise exception 'cant_remove_owner'; end if;
  delete from public.moderators m where m.user_id = p_user;
end;
$$;

-- Moderador: questões reportadas (com motivo), já separadas pela IA. A IA revisa cada aviso no aparelho do aluno
-- (report_question grava o veredito); aqui ele vira uma fila:
--   'conferir'    = a IA não conseguiu decidir (erro ou sem veredito): olhar primeiro;
--   'ia_discorda' = a IA achou a questão certa, mas o aluno reclamou: vale conferir;
--   'ia_achou'    = a IA achou problema e não trocou a questão;
--   'ia_resolveu' = a IA achou problema e já trocou a questão para o aluno: só confirmar.
-- Não revistas primeiro. Erros: login, not_moderator.
create or replace function public.list_question_reports(p_include_reviewed boolean default false, p_limit integer default 50)
returns table (id bigint, reason text, question jsonb, ai_verdict text, ai_note text, replaced boolean, source text,
               created_at timestamptz, reviewed_at timestamptz, reporter text, triage text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'login'; end if;
  if not exists (select 1 from public.moderators m where m.user_id = (select auth.uid())) then raise exception 'not_moderator'; end if;
  return query
  select r.id, r.reason, r.question, r.ai_verdict, r.ai_note, r.replaced, r.source, r.created_at, r.reviewed_at,
         coalesce(nullif(p.username, ''), 'aluno')::text,
         case when r.ai_verdict = 'ok' then 'ia_discorda'
              when r.ai_verdict = 'problem' and r.replaced then 'ia_resolveu'
              when r.ai_verdict = 'problem' then 'ia_achou'
              else 'conferir' end
    from public.question_reports r left join public.profiles p on p.id = r.user_id
   where coalesce(p_include_reviewed, false) or r.reviewed_at is null
   order by (r.reviewed_at is not null),
            case when r.ai_verdict = 'ok' then 1 when r.ai_verdict = 'problem' and not r.replaced then 2
                 when r.ai_verdict = 'problem' then 3 else 0 end,
            r.created_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

-- Moderador marca (ou desmarca) uma questão reportada como revista.
create or replace function public.review_question_report(p_id bigint, p_reviewed boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'login'; end if;
  if not exists (select 1 from public.moderators m where m.user_id = me) then raise exception 'not_moderator'; end if;
  update public.question_reports r
     set reviewed_at = case when p_reviewed then now() end, reviewed_by = case when p_reviewed then me end
   where r.id = p_id;
  if not found then raise exception 'not_found'; end if;
end;
$$;

revoke all on function public.staff_apply_plan(text, text), public.staff_find_account(text) from public, anon, authenticated;
revoke all on function public.is_owner(), public.set_my_plan(text), public.owner_lookup_account(text), public.owner_set_plan(uuid, text),
  public.owner_list_moderators(), public.owner_add_moderator(uuid), public.owner_remove_moderator(uuid),
  public.list_question_reports(boolean, integer), public.review_question_report(bigint, boolean) from public, anon;
grant execute on function public.is_owner(), public.set_my_plan(text), public.owner_lookup_account(text), public.owner_set_plan(uuid, text),
  public.owner_list_moderators(), public.owner_add_moderator(uuid), public.owner_remove_moderator(uuid),
  public.list_question_reports(boolean, integer), public.review_question_report(bigint, boolean) to authenticated;
