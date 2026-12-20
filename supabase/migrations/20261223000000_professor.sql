-- Study Quest: versão de professor.
-- * Painel do professor (dono da turma): quem estudou na semana, a matéria em que a turma mais erra no mês
--   e as notas dos simulados da turma.
-- * Simulado da turma: o professor monta uma vez e todos os alunos fazem as mesmas questões.
-- * Quem paga é o professor ou a escola: alunos da turma de um professor com plano Professor usam a IA do
--   Study Quest com o limite do Premium, de graça. O Premium (molduras, avatares) continua separado.
-- * Moldura exclusiva de professor (plano Professor) e moldura do dono no ranking.
-- Só tabelas e funções novas; as funções trocadas continuam devolvendo o mesmo para quem já usa.
-- Ao entrar numa turma, o aluno é avisado do que o professor vê.

-- Matérias do mês de cada aluno (só de quem está em alguma turma).
create table if not exists public.subject_stats (
  user_id uuid not null references auth.users (id) on delete cascade,
  month date not null,
  subject text not null check (char_length(subject) between 1 and 80),
  answered integer not null default 0 check (answered >= 0),
  wrong integer not null default 0 check (wrong >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, month, subject)
);
alter table public.subject_stats enable row level security; -- sem políticas
revoke all on public.subject_stats from public, anon, authenticated;

create table if not exists public.class_exams (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  kind text not null check (kind in ('real', 'ia')),
  areas text[] not null,
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and octet_length(questions::text) < 1000000),
  due date,
  created_at timestamptz not null default now()
);
create index if not exists class_exams_class on public.class_exams (class_id, created_at desc);
alter table public.class_exams enable row level security; -- sem políticas: só as funções abaixo
revoke all on public.class_exams from public, anon, authenticated;

create table if not exists public.class_exam_results (
  exam_id uuid not null references public.class_exams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  correct integer not null check (correct >= 0),
  total integer not null check (total > 0 and correct <= total),
  finished_at timestamptz not null default now(),
  primary key (exam_id, user_id)
);
alter table public.class_exam_results enable row level security;
revoke all on public.class_exam_results from public, anon, authenticated;

-- O aluno manda as matérias deste mês (lista de {subject, answered, wrong}). Só guarda se ele está em alguma turma.
create or replace function public.report_subject_stats(p_stats jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
  n integer := 0;
  item jsonb;
begin
  if me is null then raise exception 'login'; end if;
  if not exists (select 1 from public.class_members cm where cm.user_id = me) then return 0; end if;
  if jsonb_typeof(p_stats) <> 'array' then return 0; end if;
  delete from public.subject_stats where user_id = me and month = m;
  for item in select * from jsonb_array_elements(p_stats) limit 50 loop
    if char_length(coalesce(item ->> 'subject', '')) between 1 and 80 then
      insert into public.subject_stats (user_id, month, subject, answered, wrong)
      values (me, m, item ->> 'subject',
              least(greatest(coalesce((item ->> 'answered')::integer, 0), 0), 100000),
              least(greatest(coalesce((item ->> 'wrong')::integer, 0), 0), least(greatest(coalesce((item ->> 'answered')::integer, 0), 0), 100000)))
      on conflict do nothing;
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- Painel: alunos da turma com o XP desta semana e da passada (só o dono da turma).
create or replace function public.class_overview(p_class uuid)
returns table (user_id uuid, display_name text, username text, week_xp integer, last_week_xp integer, last_seen timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_owner(p_class) then raise exception 'not_owner'; end if;
  return query
  select cm.user_id, coalesce(p.display_name, ''), p.username,
         coalesce(w.xp, 0), coalesce(lw.xp, 0),
         (select max(x.updated_at) from public.weekly_xp x where x.user_id = cm.user_id)
    from public.class_members cm
    left join public.profiles p on p.id = cm.user_id
    left join public.weekly_xp w on w.user_id = cm.user_id and w.week_start = public.current_week_start()
    left join public.weekly_xp lw on lw.user_id = cm.user_id and lw.week_start = public.current_week_start() - 7
   where cm.class_id = p_class
   order by coalesce(w.xp, 0) desc, p.display_name;
end;
$$;

-- Painel: matérias do mês somando a turma, da que mais erra para a que menos erra (só o dono).
create or replace function public.class_subjects(p_class uuid)
returns table (subject text, answered bigint, wrong bigint, students bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_owner(p_class) then raise exception 'not_owner'; end if;
  return query
  select s.subject, sum(s.answered)::bigint, sum(s.wrong)::bigint, count(distinct s.user_id)::bigint
    from public.subject_stats s
    join public.class_members cm on cm.user_id = s.user_id and cm.class_id = p_class
   where s.month = date_trunc('month', now() at time zone 'America/Sao_Paulo')::date
   group by s.subject
   order by sum(s.wrong) desc, sum(s.answered) desc
   limit 30;
end;
$$;

-- Professor cria o simulado da turma com as questões já prontas (todos fazem as mesmas).
create or replace function public.create_class_exam(p_class uuid, p_title text, p_kind text, p_areas text[], p_questions jsonb, p_due date)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  id uuid;
begin
  if not public.is_class_owner(p_class) then raise exception 'not_owner'; end if;
  if jsonb_array_length(p_questions) not between 1 and 90 then raise exception 'questions'; end if;
  if (select count(*) from public.class_exams e where e.class_id = p_class) >= 100 then raise exception 'too_many_exams'; end if;
  insert into public.class_exams (class_id, title, kind, areas, questions, due)
  values (p_class, left(trim(p_title), 120), p_kind, p_areas, p_questions, p_due)
  returning class_exams.id into id;
  return id;
end;
$$;

create or replace function public.delete_class_exam(p_exam uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  select e.class_id into cid from public.class_exams e where e.id = p_exam;
  if cid is null or not public.is_class_owner(cid) then raise exception 'not_owner'; end if;
  delete from public.class_exams where id = p_exam;
end;
$$;

-- Simulados das turmas (do professor ou do aluno). O aluno recebe as questões e a própria nota;
-- o professor recebe quantos fizeram e a média.
create or replace function public.my_class_exams()
returns table (id uuid, class_id uuid, class_name text, title text, kind text, areas text[], due date, created_at timestamptz,
               is_owner boolean, questions jsonb, my_correct integer, my_total integer, done_count bigint, avg_pct numeric)
language sql stable security definer set search_path = '' as $$
  select e.id, e.class_id, c.name, e.title, e.kind, e.areas, e.due, e.created_at,
         c.owner_id = (select auth.uid()),
         case when c.owner_id = (select auth.uid()) then null else e.questions end,
         r.correct, r.total,
         case when c.owner_id = (select auth.uid()) then (select count(*) from public.class_exam_results x where x.exam_id = e.id) end,
         case when c.owner_id = (select auth.uid()) then (select round(avg(x.correct::numeric / x.total) * 100) from public.class_exam_results x where x.exam_id = e.id) end
    from public.class_exams e
    join public.classes c on c.id = e.class_id
    left join public.class_exam_results r on r.exam_id = e.id and r.user_id = (select auth.uid())
   where c.owner_id = (select auth.uid())
      or exists (select 1 from public.class_members cm where cm.class_id = e.class_id and cm.user_id = (select auth.uid()))
   order by e.created_at desc
   limit 100;
$$;

-- Notas de um simulado da turma (só o dono).
create or replace function public.class_exam_results_for(p_exam uuid)
returns table (user_id uuid, display_name text, username text, correct integer, total integer, finished_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  cid uuid;
begin
  select e.class_id into cid from public.class_exams e where e.id = p_exam;
  if cid is null or not public.is_class_owner(cid) then raise exception 'not_owner'; end if;
  return query
  select r.user_id, coalesce(p.display_name, ''), p.username, r.correct, r.total, r.finished_at
    from public.class_exam_results r left join public.profiles p on p.id = r.user_id
   where r.exam_id = p_exam
   order by r.correct desc, r.finished_at;
end;
$$;

-- O aluno manda a nota do simulado da turma (vale a primeira vez que termina).
create or replace function public.submit_class_exam(p_exam uuid, p_correct integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e public.class_exams;
  total integer;
begin
  if me is null then raise exception 'login'; end if;
  select * into e from public.class_exams x where x.id = p_exam;
  if not found or not exists (select 1 from public.class_members cm where cm.class_id = e.class_id and cm.user_id = me) then
    raise exception 'not_member';
  end if;
  total := jsonb_array_length(e.questions);
  insert into public.class_exam_results (exam_id, user_id, correct, total)
  values (p_exam, me, least(greatest(coalesce(p_correct, 0), 0), total), total)
  on conflict (exam_id, user_id) do nothing;
end;
$$;

-- Plano para a IA: o da própria conta; senão, Premium para quem está na turma de um professor com plano Professor.
create or replace function public.ai_plan_for(p_user uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    public.premium_plan_for(p_user),
    (select 'premium' from public.class_members cm join public.classes c on c.id = cm.class_id
      where cm.user_id = p_user and public.premium_plan_for(c.owner_id) = 'professor' limit 1)
  );
$$;

-- Ranking: aceita a moldura do dono (coroa) e a de professor, só para quem tem direito.
alter table public.ranking drop constraint if exists ranking_frame_check;
alter table public.ranking add constraint ranking_frame_check check (frame in ('nenhuma', 'dourada', 'explosiva', 'explosiva-30', 'coroa', 'professor'));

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
  if frame = 'coroa' then
    if not exists (select 1 from public.moderators m where m.user_id = me and m.is_owner) then frame := 'nenhuma'; end if;
  elsif frame = 'professor' then
    if public.premium_plan_for(me) is distinct from 'professor' then frame := 'nenhuma'; end if;
  else
    -- Moldura só no Premium, e só se a pessoa tem direito (a de 30 dias é contada no aparelho).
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
$$;

revoke all on function public.report_subject_stats(jsonb) from public, anon;
revoke all on function public.class_overview(uuid) from public, anon;
revoke all on function public.class_subjects(uuid) from public, anon;
revoke all on function public.create_class_exam(uuid, text, text, text[], jsonb, date) from public, anon;
revoke all on function public.delete_class_exam(uuid) from public, anon;
revoke all on function public.my_class_exams() from public, anon;
revoke all on function public.class_exam_results_for(uuid) from public, anon;
revoke all on function public.submit_class_exam(uuid, integer) from public, anon;
revoke all on function public.ai_plan_for(uuid) from public, anon, authenticated;
revoke all on function public.join_ranking(text, text, text, integer, text, text) from public, anon;
grant execute on function public.report_subject_stats(jsonb) to authenticated;
grant execute on function public.class_overview(uuid) to authenticated;
grant execute on function public.class_subjects(uuid) to authenticated;
grant execute on function public.create_class_exam(uuid, text, text, text[], jsonb, date) to authenticated;
grant execute on function public.delete_class_exam(uuid) to authenticated;
grant execute on function public.my_class_exams() to authenticated;
grant execute on function public.class_exam_results_for(uuid) to authenticated;
grant execute on function public.submit_class_exam(uuid, integer) to authenticated;
grant execute on function public.ai_plan_for(uuid) to service_role;
grant execute on function public.join_ranking(text, text, text, integer, text, text) to authenticated;
