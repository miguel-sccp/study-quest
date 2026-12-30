-- Prova da turma corrigida no servidor. PASSO 1: aplicar ANTES de publicar o app novo.
-- Só cria funções novas: o app que está no ar continua funcionando igual. Não muda nenhum dado.

-- Igual a my_class_exams, mas o aluno só recebe a resposta e a explicação depois de entregar.
create or replace function public.my_class_exams_v2()
returns table(id uuid, class_id uuid, class_name text, title text, kind text, areas text[], due date, created_at timestamptz,
              is_owner boolean, questions jsonb, my_correct integer, my_total integer, done_count bigint, avg_pct numeric)
language sql stable security definer set search_path to ''
as $$
  select e.id, e.class_id, c.name, e.title, e.kind, e.areas, e.due, e.created_at,
         c.owner_id = (select auth.uid()),
         case when c.owner_id = (select auth.uid()) then null
              when r.user_id is not null then e.questions
              else (select jsonb_agg(q.item - 'correct' - 'explanation' order by q.n) from jsonb_array_elements(e.questions) with ordinality q(item, n)) end,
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

-- O aluno manda as respostas (índice da opção, ou null em branco) e o servidor corrige. Vale a primeira entrega.
create or replace function public.submit_class_exam_answers(p_exam uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  me uuid := (select auth.uid());
  e public.class_exams;
  r public.class_exam_results;
  n integer;
  hits integer;
begin
  if me is null then raise exception 'login'; end if;
  select * into e from public.class_exams x where x.id = p_exam;
  if not found or not exists (select 1 from public.class_members cm where cm.class_id = e.class_id and cm.user_id = me) then
    raise exception 'not_member';
  end if;
  n := jsonb_array_length(e.questions);
  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) <> n then raise exception 'answers_mismatch'; end if;
  select count(*) into hits
    from jsonb_array_elements(e.questions) with ordinality q(item, i)
    join jsonb_array_elements(p_answers) with ordinality a(item, i) using (i)
   where jsonb_typeof(q.item -> 'correct') = 'number' and q.item -> 'correct' = a.item;
  insert into public.class_exam_results (exam_id, user_id, correct, total)
  values (p_exam, me, hits, n)
  on conflict (exam_id, user_id) do nothing;
  select * into r from public.class_exam_results x where x.exam_id = p_exam and x.user_id = me;
  return jsonb_build_object('correct', r.correct, 'total', r.total, 'questions', e.questions);
end;
$$;

revoke all on function public.my_class_exams_v2() from public, anon;
revoke all on function public.submit_class_exam_answers(uuid, jsonb) from public, anon;
grant execute on function public.my_class_exams_v2() to authenticated;
grant execute on function public.submit_class_exam_answers(uuid, jsonb) to authenticated;
