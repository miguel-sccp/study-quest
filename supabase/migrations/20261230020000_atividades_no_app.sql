-- 0.2.12: toda atividade da turma dá para fazer dentro do app.
-- Novo tipo "trilha" (ligada a uma trilha publicada na turma), entrega escrita em qualquer tipo
-- (menos aula) e a trilha ligada aparece no quadro da turma. Nenhum dado existente é apagado ou alterado.

alter table public.class_activities drop constraint if exists class_activities_kind_check;
alter table public.class_activities add constraint class_activities_kind_check
  check (kind in ('tarefa', 'trabalho', 'prova', 'simulado', 'redacao', 'aula', 'outro', 'trilha'));
alter table public.class_activities add column if not exists track_id uuid references public.class_tracks (id) on delete set null;

-- Mesma função de antes com a trilha ligada (p_track). A versão antiga continua para os apps antigos.
create or replace function public.save_class_activity(p_id uuid, p_class uuid, p_title text, p_kind text, p_description text,
  p_due date, p_points numeric, p_term smallint, p_exam uuid, p_essay_theme text, p_track uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  rid uuid;
begin
  if p_track is not null and not exists (select 1 from public.class_tracks tr where tr.id = p_track and tr.class_id = p_class) then
    raise exception 'track_not_in_class';
  end if;
  rid := public.save_class_activity(p_id, p_class, p_title, p_kind, p_description, p_due, p_points, p_term, p_exam, p_essay_theme);
  update public.class_activities a set track_id = case when p_kind = 'trilha' then p_track end where a.id = rid;
  return rid;
end;
$$;
revoke all on function public.save_class_activity(uuid, uuid, text, text, text, date, numeric, smallint, uuid, text, uuid) from public, anon;
grant execute on function public.save_class_activity(uuid, uuid, text, text, text, date, numeric, smallint, uuid, text, uuid) to authenticated;

-- Entrega escrita: redação (com a correção da IA) e qualquer outro tipo, menos aula.
create or replace function public.submit_activity_essay(p_activity uuid, p_essay text, p_ai jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  a public.class_activities;
begin
  if me is null then raise exception 'login'; end if;
  select * into a from public.class_activities x where x.id = p_activity;
  if not found or a.kind = 'aula' or not exists (select 1 from public.class_members cm where cm.class_id = a.class_id and cm.user_id = me) then
    raise exception 'not_member';
  end if;
  if char_length(coalesce(trim(p_essay), '')) < (case when a.kind = 'redacao' then 50 else 5 end) then raise exception 'essay_short'; end if;
  if exists (select 1 from public.class_activity_marks m where m.activity_id = p_activity and m.user_id = me and m.grade is not null) then
    raise exception 'already_graded';
  end if;
  insert into public.class_activity_marks as m (activity_id, user_id, done_at, essay, essay_ai)
  values (p_activity, me, now(), left(trim(p_essay), 6000), case when a.kind = 'redacao' and jsonb_typeof(p_ai) = 'object' then p_ai end)
  on conflict (activity_id, user_id) do update set done_at = now(), essay = excluded.essay, essay_ai = excluded.essay_ai, updated_at = now();
end;
$$;

-- Quadro da turma: igual ao de antes, agora com a trilha ligada (track_id).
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
        'term', a.term, 'exam_id', a.exam_id, 'track_id', a.track_id, 'essay_theme', a.essay_theme, 'created_at', a.created_at,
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
