-- Study Quest 0.2.3: plano Professor.
-- Só tabelas e funções NOVAS (nada existente é apagado ou alterado, exceto aceitar o tipo 'proprio' nos simulados).
--
-- * Atividades da turma: tarefa com prazo, trabalho, prova, simulado, redação, aula... O professor diz quanto vale
--   (opcional) e em qual bimestre conta. O app soma a nota de cada aluno por bimestre.
-- * Notas são opcionais: ficam escondidas até o professor ligar "Notas" na turma. O aluno vê só as dele.
-- * Ranking só da turma (o professor liga), banco de aulas (links em ordem), relatório por aluno, mapa de calor,
--   redação da turma corrigida com ajuda da IA, simulado com questões do próprio professor.
-- * Tudo que o professor CRIA aqui pede o plano Professor (ou a conta do dono do app). O que já existia
--   (painel, simulados da turma) continua igual para quem já usa.
--
-- Teste grátis do plano Professor (enquanto a venda não está ligada), igual ao Premium grátis:
--   update public.teacher_config set free_enabled = false;   -- desliga o teste grátis
-- Limites do plano grátis para quem CRIA turma (valem quando a migração 20261226100000 for aplicada, na publicação):
--   update public.teacher_config set free_max_classes = 1, free_max_students = 30;

create table if not exists public.teacher_config (
  id boolean primary key default true check (id),
  free_enabled boolean not null default true,
  free_days integer not null default 30 check (free_days between 1 and 366),
  free_max_classes integer not null default 1 check (free_max_classes between 0 and 1000),
  free_max_students integer not null default 30 check (free_max_students between 1 and 100000),
  updated_at timestamptz not null default now()
);
alter table public.teacher_config enable row level security;
insert into public.teacher_config (id) values (true) on conflict (id) do nothing;
drop policy if exists "ler config do professor" on public.teacher_config;
create policy "ler config do professor" on public.teacher_config for select to anon, authenticated using (true);
grant select on public.teacher_config to anon, authenticated;

-- Simulado com as questões do próprio professor.
alter table public.class_exams drop constraint if exists class_exams_kind_check;
alter table public.class_exams add constraint class_exams_kind_check check (kind in ('real', 'ia', 'proprio'));

-- Quem tem o plano Professor (o dono do app também, para testar).
create or replace function public.has_teacher_plan(p_user uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.premium_plan_for(p_user) = 'professor'
      or exists (select 1 from public.moderators m where m.user_id = p_user and m.is_owner);
$$;

-- Dono da turma COM plano Professor. Erros: not_owner, professor_plan.
create or replace function public.require_teacher(p_class uuid)
returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_class_owner(p_class) then raise exception 'not_owner'; end if;
  if not coalesce(public.has_teacher_plan((select auth.uid())), false) then raise exception 'professor_plan'; end if;
end;
$$;

create table if not exists public.class_settings (
  class_id uuid primary key references public.classes (id) on delete cascade,
  grades_enabled boolean not null default false,
  ranking_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.class_settings enable row level security; -- sem políticas: só as funções
revoke all on public.class_settings from public, anon, authenticated;

create table if not exists public.class_activities (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  kind text not null check (kind in ('tarefa', 'trabalho', 'prova', 'simulado', 'redacao', 'aula', 'outro')),
  description text not null default '' check (char_length(description) <= 2000),
  due date,
  points numeric(6, 2) check (points is null or (points > 0 and points <= 1000)),
  term smallint not null check (term between 1 and 4),
  exam_id uuid references public.class_exams (id) on delete set null,
  essay_theme text check (essay_theme is null or char_length(essay_theme) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists class_activities_class on public.class_activities (class_id, created_at desc);
alter table public.class_activities enable row level security;
revoke all on public.class_activities from public, anon, authenticated;

create table if not exists public.class_activity_marks (
  activity_id uuid not null references public.class_activities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  done_at timestamptz,
  grade numeric(6, 2) check (grade is null or grade >= 0),
  feedback text check (feedback is null or char_length(feedback) <= 1000),
  essay text check (essay is null or char_length(essay) <= 6000),
  essay_ai jsonb check (essay_ai is null or octet_length(essay_ai::text) < 20000),
  updated_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);
alter table public.class_activity_marks enable row level security;
revoke all on public.class_activity_marks from public, anon, authenticated;

create table if not exists public.class_lessons (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  subject text not null default '' check (char_length(subject) <= 80),
  title text not null check (char_length(title) between 1 and 160),
  url text not null check (url ~ '^https://' and char_length(url) <= 500),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists class_lessons_class on public.class_lessons (class_id, position);
alter table public.class_lessons enable row level security;
revoke all on public.class_lessons from public, anon, authenticated;

-- Bimestre padrão pela data (calendário escolar comum): fev-abr = 1º, mai-jul = 2º, ago-set = 3º, out-jan = 4º.
create or replace function public.term_of(d date)
returns smallint
language sql immutable set search_path = '' as $$
  select (case when extract(month from d) between 2 and 4 then 1
               when extract(month from d) between 5 and 7 then 2
               when extract(month from d) between 8 and 9 then 3
               else 4 end)::smallint;
$$;

-- Nota de um aluno numa atividade: a que o professor deu; num simulado ligado, a proporcional ao acerto.
create or replace function public.activity_grade(a public.class_activities, p_user uuid)
returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.grade from public.class_activity_marks m where m.activity_id = a.id and m.user_id = p_user),
    case when a.points is not null and a.exam_id is not null then
      (select round(r.correct::numeric / r.total * a.points, 2) from public.class_exam_results r where r.exam_id = a.exam_id and r.user_id = p_user)
    end
  );
$$;

create or replace function public.set_class_settings(p_class uuid, p_grades boolean, p_ranking boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_teacher(p_class);
  insert into public.class_settings as s (class_id, grades_enabled, ranking_enabled)
  values (p_class, coalesce(p_grades, false), coalesce(p_ranking, false))
  on conflict (class_id) do update set grades_enabled = excluded.grades_enabled, ranking_enabled = excluded.ranking_enabled, updated_at = now();
end;
$$;

-- Cria (p_id nulo) ou edita uma atividade. Devolve o id.
create or replace function public.save_class_activity(p_id uuid, p_class uuid, p_title text, p_kind text, p_description text,
  p_due date, p_points numeric, p_term smallint, p_exam uuid, p_essay_theme text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  rid uuid := p_id;
  t smallint := coalesce(p_term, public.term_of(coalesce(p_due, (now() at time zone 'America/Sao_Paulo')::date)));
begin
  perform public.require_teacher(p_class);
  if p_exam is not null and not exists (select 1 from public.class_exams e where e.id = p_exam and e.class_id = p_class) then
    raise exception 'exam_not_in_class';
  end if;
  if rid is null then
    if (select count(*) from public.class_activities a where a.class_id = p_class) >= 500 then raise exception 'too_many_activities'; end if;
    insert into public.class_activities (class_id, title, kind, description, due, points, term, exam_id, essay_theme)
    values (p_class, left(trim(p_title), 120), p_kind, left(coalesce(p_description, ''), 2000), p_due, p_points, t, p_exam, nullif(left(trim(coalesce(p_essay_theme, '')), 300), ''))
    returning id into rid;
  else
    update public.class_activities a
       set title = left(trim(p_title), 120), kind = p_kind, description = left(coalesce(p_description, ''), 2000), due = p_due,
           points = p_points, term = t, exam_id = p_exam, essay_theme = nullif(left(trim(coalesce(p_essay_theme, '')), 300), '')
     where a.id = rid and a.class_id = p_class;
    if not found then raise exception 'not_found'; end if;
  end if;
  return rid;
end;
$$;

create or replace function public.delete_class_activity(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  select a.class_id into cid from public.class_activities a where a.id = p_id;
  if cid is null or not public.is_class_owner(cid) then raise exception 'not_owner'; end if;
  delete from public.class_activities where id = p_id;
end;
$$;

-- Professor lança a nota (nulo apaga a nota) e um comentário.
create or replace function public.set_activity_grade(p_activity uuid, p_user uuid, p_grade numeric, p_feedback text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.class_activities;
begin
  select * into a from public.class_activities x where x.id = p_activity;
  if not found then raise exception 'not_found'; end if;
  perform public.require_teacher(a.class_id);
  if not exists (select 1 from public.class_members cm where cm.class_id = a.class_id and cm.user_id = p_user) then raise exception 'not_member'; end if;
  if p_grade is not null and (p_grade < 0 or (a.points is not null and p_grade > a.points)) then raise exception 'grade_range'; end if;
  insert into public.class_activity_marks as m (activity_id, user_id, grade, feedback)
  values (p_activity, p_user, p_grade, nullif(left(trim(coalesce(p_feedback, '')), 1000), ''))
  on conflict (activity_id, user_id) do update set grade = excluded.grade, feedback = excluded.feedback, updated_at = now();
end;
$$;

-- Aluno marca a tarefa como feita (ou desmarca).
create or replace function public.mark_activity_done(p_activity uuid, p_done boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  cid uuid;
begin
  if me is null then raise exception 'login'; end if;
  select a.class_id into cid from public.class_activities a where a.id = p_activity;
  if cid is null or not exists (select 1 from public.class_members cm where cm.class_id = cid and cm.user_id = me) then raise exception 'not_member'; end if;
  insert into public.class_activity_marks as m (activity_id, user_id, done_at)
  values (p_activity, me, case when p_done then now() end)
  on conflict (activity_id, user_id) do update set done_at = case when p_done then coalesce(m.done_at, now()) end, updated_at = now();
end;
$$;

-- Aluno entrega a redação da turma (texto + correção que a IA fez no aparelho dele). Pode reenviar até o professor dar nota.
create or replace function public.submit_activity_essay(p_activity uuid, p_essay text, p_ai jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  a public.class_activities;
begin
  if me is null then raise exception 'login'; end if;
  select * into a from public.class_activities x where x.id = p_activity;
  if not found or a.kind <> 'redacao' or not exists (select 1 from public.class_members cm where cm.class_id = a.class_id and cm.user_id = me) then
    raise exception 'not_member';
  end if;
  if char_length(coalesce(trim(p_essay), '')) < 50 then raise exception 'essay_short'; end if;
  if exists (select 1 from public.class_activity_marks m where m.activity_id = p_activity and m.user_id = me and m.grade is not null) then
    raise exception 'already_graded';
  end if;
  insert into public.class_activity_marks as m (activity_id, user_id, done_at, essay, essay_ai)
  values (p_activity, me, now(), left(trim(p_essay), 6000), case when jsonb_typeof(p_ai) = 'object' then p_ai end)
  on conflict (activity_id, user_id) do update set done_at = now(), essay = excluded.essay, essay_ai = excluded.essay_ai, updated_at = now();
end;
$$;

create or replace function public.save_class_lesson(p_id uuid, p_class uuid, p_subject text, p_title text, p_url text, p_position integer)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  rid uuid := p_id;
begin
  perform public.require_teacher(p_class);
  if trim(p_url) !~ '^https://[^\s]+$' then raise exception 'bad_url'; end if;
  if rid is null then
    if (select count(*) from public.class_lessons l where l.class_id = p_class) >= 300 then raise exception 'too_many_lessons'; end if;
    insert into public.class_lessons (class_id, subject, title, url, position)
    values (p_class, left(trim(coalesce(p_subject, '')), 80), left(trim(p_title), 160), trim(p_url),
            coalesce(p_position, (select coalesce(max(l.position), 0) + 1 from public.class_lessons l where l.class_id = p_class)))
    returning id into rid;
  else
    update public.class_lessons l set subject = left(trim(coalesce(p_subject, '')), 80), title = left(trim(p_title), 160), url = trim(p_url),
           position = coalesce(p_position, l.position)
     where l.id = rid and l.class_id = p_class;
    if not found then raise exception 'not_found'; end if;
  end if;
  return rid;
end;
$$;

create or replace function public.delete_class_lesson(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  select l.class_id into cid from public.class_lessons l where l.id = p_id;
  if cid is null or not public.is_class_owner(cid) then raise exception 'not_owner'; end if;
  delete from public.class_lessons where id = p_id;
end;
$$;

-- Tudo de uma turma de uma vez (professor ou aluno). O aluno recebe só as marcas e notas DELE;
-- notas só aparecem se o professor ligou "Notas"; o ranking só se ele ligou o ranking.
create or replace function public.class_board(p_class uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  owner boolean := public.is_class_owner(p_class);
  st public.class_settings;
  members integer;
begin
  if me is null then raise exception 'login'; end if;
  if not owner and not public.is_class_member(p_class) then raise exception 'not_member'; end if;
  select * into st from public.class_settings s where s.class_id = p_class;
  select count(*) into members from public.class_members cm where cm.class_id = p_class;
  return jsonb_build_object(
    'is_owner', owner,
    'teacher_plan', coalesce(public.has_teacher_plan((select c.owner_id from public.classes c where c.id = p_class)), false),
    'grades_enabled', coalesce(st.grades_enabled, false),
    'ranking_enabled', coalesce(st.ranking_enabled, false),
    'members', members,
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'title', a.title, 'kind', a.kind, 'description', a.description, 'due', a.due,
        'points', case when owner or coalesce(st.grades_enabled, false) then a.points end,
        'term', a.term, 'exam_id', a.exam_id, 'essay_theme', a.essay_theme, 'created_at', a.created_at,
        'done_count', case when owner then (select count(*) from public.class_activity_marks m where m.activity_id = a.id and m.done_at is not null) end,
        'my_done_at', case when not owner then (select m.done_at from public.class_activity_marks m where m.activity_id = a.id and m.user_id = me) end,
        'my_grade', case when not owner and coalesce(st.grades_enabled, false) then public.activity_grade(a, me) end,
        'my_feedback', case when not owner then (select m.feedback from public.class_activity_marks m where m.activity_id = a.id and m.user_id = me) end,
        'my_essay', case when not owner then (select m.essay is not null from public.class_activity_marks m where m.activity_id = a.id and m.user_id = me) end
      ) order by a.term, coalesce(a.due, a.created_at::date), a.created_at)
      from public.class_activities a where a.class_id = p_class), '[]'::jsonb),
    'lessons', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'subject', l.subject, 'title', l.title, 'url', l.url, 'position', l.position) order by l.position, l.created_at)
      from public.class_lessons l where l.class_id = p_class), '[]'::jsonb),
    'ranking', case when owner or coalesce(st.ranking_enabled, false) then coalesce((
      select jsonb_agg(jsonb_build_object('user_id', x.user_id, 'name', x.name, 'week_xp', x.xp, 'me', x.user_id = me) order by x.xp desc, x.name)
      from (
        select cm.user_id, coalesce(nullif(p.username, ''), p.display_name, 'Aluno') as name, coalesce(w.xp, 0) as xp
          from public.class_members cm
          left join public.profiles p on p.id = cm.user_id
          left join public.weekly_xp w on w.user_id = cm.user_id and w.week_start = public.current_week_start()
         where cm.class_id = p_class
      ) x), '[]'::jsonb) end
  );
end;
$$;

-- Tarefas de todas as turmas em que estudo (para o aviso no Início).
create or replace function public.my_class_activities()
returns table (id uuid, class_id uuid, class_name text, title text, kind text, due date, created_at timestamptz, done boolean)
language sql stable security definer set search_path = '' as $$
  select a.id, a.class_id, c.name, a.title, a.kind, a.due, a.created_at,
         exists (select 1 from public.class_activity_marks m where m.activity_id = a.id and m.user_id = (select auth.uid()) and m.done_at is not null)
    from public.class_activities a
    join public.classes c on c.id = a.class_id
    join public.class_members cm on cm.class_id = a.class_id and cm.user_id = (select auth.uid())
   where a.created_at > now() - interval '120 days'
   order by coalesce(a.due, a.created_at::date), a.created_at
   limit 200;
$$;

-- Boletim (só o professor): uma linha por aluno e atividade.
create or replace function public.class_gradebook(p_class uuid)
returns table (user_id uuid, name text, activity_id uuid, done_at timestamptz, grade numeric, feedback text, essay text, essay_ai jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_teacher(p_class);
  return query
  select cm.user_id, coalesce(nullif(p.display_name, ''), p.username, 'Aluno'), a.id, m.done_at, public.activity_grade(a, cm.user_id), m.feedback, m.essay, m.essay_ai
    from public.class_members cm
    cross join public.class_activities a
    left join public.profiles p on p.id = cm.user_id
    left join public.class_activity_marks m on m.activity_id = a.id and m.user_id = cm.user_id
   where cm.class_id = p_class and a.class_id = p_class
   order by 2, a.term, a.created_at;
end;
$$;

-- Mapa de calor (só o professor): erro de cada aluno em cada matéria neste mês.
create or replace function public.class_heatmap(p_class uuid)
returns table (user_id uuid, name text, subject text, answered integer, wrong integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_teacher(p_class);
  return query
  select s.user_id, coalesce(nullif(p.display_name, ''), p.username, 'Aluno'), s.subject, s.answered, s.wrong
    from public.subject_stats s
    join public.class_members cm on cm.user_id = s.user_id and cm.class_id = p_class
    left join public.profiles p on p.id = s.user_id
   where s.month = date_trunc('month', now() at time zone 'America/Sao_Paulo')::date
   order by 2, s.subject;
end;
$$;

-- Relatório de um aluno (só o professor): XP das últimas 8 semanas, matérias do mês, simulados e atividades.
create or replace function public.class_student_report(p_class uuid, p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_teacher(p_class);
  if not exists (select 1 from public.class_members cm where cm.class_id = p_class and cm.user_id = p_user) then raise exception 'not_member'; end if;
  return jsonb_build_object(
    'name', (select coalesce(nullif(p.display_name, ''), p.username, 'Aluno') from public.profiles p where p.id = p_user),
    'last_seen', (select max(x.updated_at) from public.weekly_xp x where x.user_id = p_user),
    'weeks', coalesce((select jsonb_agg(jsonb_build_object('week', w.week_start, 'xp', w.xp) order by w.week_start)
                         from public.weekly_xp w where w.user_id = p_user and w.week_start > public.current_week_start() - 56), '[]'::jsonb),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('subject', s.subject, 'answered', s.answered, 'wrong', s.wrong) order by s.wrong desc)
                            from public.subject_stats s where s.user_id = p_user
                             and s.month = date_trunc('month', now() at time zone 'America/Sao_Paulo')::date), '[]'::jsonb),
    'exams', coalesce((select jsonb_agg(jsonb_build_object('title', e.title, 'correct', r.correct, 'total', r.total, 'finished_at', r.finished_at) order by e.created_at)
                         from public.class_exams e left join public.class_exam_results r on r.exam_id = e.id and r.user_id = p_user
                        where e.class_id = p_class), '[]'::jsonb),
    'activities', coalesce((select jsonb_agg(jsonb_build_object('title', a.title, 'kind', a.kind, 'term', a.term, 'points', a.points, 'due', a.due,
                                   'done', m.done_at is not null, 'grade', public.activity_grade(a, p_user)) order by a.term, a.created_at)
                              from public.class_activities a left join public.class_activity_marks m on m.activity_id = a.id and m.user_id = p_user
                             where a.class_id = p_class), '[]'::jsonb)
  );
end;
$$;

-- Teste grátis do plano Professor (o checkout de teste chama isto). Erros: login, free_off.
create or replace function public.claim_free_teacher()
returns table (plan text, until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  me text;
  cfg public.teacher_config;
begin
  select lower(u.email) into me from auth.users u where u.id = (select auth.uid());
  if me is null then raise exception 'login'; end if;
  select * into cfg from public.teacher_config k where k.id;
  if not found or not cfg.free_enabled then raise exception 'free_off'; end if;
  if not exists (select 1 from public.premium_access a where a.email = me and a.until > now() and a.plan = 'professor' and a.source <> 'gratis') then
    insert into public.premium_access as a (email, plan, until, source, ref)
    values (me, 'professor', now() + make_interval(days => cfg.free_days), 'gratis', 'gratis-professor')
    on conflict (email) do update
      set plan = 'professor', until = greatest(a.until, excluded.until), source = case when a.source = 'gratis' then 'gratis' else a.source end,
          ref = excluded.ref, updated_at = now();
  end if;
  return query select a.plan, a.until from public.premium_access a where a.email = me;
end;
$$;

revoke all on function public.has_teacher_plan(uuid), public.require_teacher(uuid), public.term_of(date),
  public.activity_grade(public.class_activities, uuid) from public, anon, authenticated;
revoke all on function public.set_class_settings(uuid, boolean, boolean),
  public.save_class_activity(uuid, uuid, text, text, text, date, numeric, smallint, uuid, text),
  public.delete_class_activity(uuid), public.set_activity_grade(uuid, uuid, numeric, text),
  public.mark_activity_done(uuid, boolean), public.submit_activity_essay(uuid, text, jsonb),
  public.save_class_lesson(uuid, uuid, text, text, text, integer), public.delete_class_lesson(uuid),
  public.class_board(uuid), public.my_class_activities(), public.class_gradebook(uuid), public.class_heatmap(uuid),
  public.class_student_report(uuid, uuid), public.claim_free_teacher() from public, anon;
grant execute on function public.set_class_settings(uuid, boolean, boolean),
  public.save_class_activity(uuid, uuid, text, text, text, date, numeric, smallint, uuid, text),
  public.delete_class_activity(uuid), public.set_activity_grade(uuid, uuid, numeric, text),
  public.mark_activity_done(uuid, boolean), public.submit_activity_essay(uuid, text, jsonb),
  public.save_class_lesson(uuid, uuid, text, text, text, integer), public.delete_class_lesson(uuid),
  public.class_board(uuid), public.my_class_activities(), public.class_gradebook(uuid), public.class_heatmap(uuid),
  public.class_student_report(uuid, uuid), public.claim_free_teacher() to authenticated;
