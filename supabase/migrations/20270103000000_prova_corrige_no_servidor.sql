-- Simulado da turma: a nota passa a ser contada no servidor, não no aparelho do aluno.
--
-- Antes: o app recebia as questões com o gabarito junto (my_class_exams) e, no fim, mandava
-- quantas o aluno acertou (submit_class_exam(p_exam, p_correct)). Como o número vinha do app,
-- dava para mandar qualquer nota; e, como o gabarito ia junto, dava para ver a resposta durante a prova.
--
-- Agora: enquanto a prova está sendo feita, as questões vão SEM o gabarito. O aluno manda as
-- respostas que marcou e o SERVIDOR conta os acertos. O gabarito só volta depois que o aluno
-- entrega (para a tela de correção). A nota vale a primeira entrega, como antes.

-- 1) my_class_exams: para o ALUNO, as questões vão sem "correct" nem "explanation" ENQUANTO ele não
--    entregou. Depois de entregar (já tem resultado), as questões voltam completas, para a correção.
--    Para o professor (dono), as questões continuam como antes (null; ele já montou a prova).
create or replace function public.my_class_exams()
returns table (id uuid, class_id uuid, class_name text, title text, kind text, areas text[], due date, created_at timestamptz,
               is_owner boolean, questions jsonb, my_correct integer, my_total integer, done_count bigint, avg_pct numeric)
language sql stable security definer set search_path = '' as $$
  select e.id, e.class_id, c.name, e.title, e.kind, e.areas, e.due, e.created_at,
         c.owner_id = (select auth.uid()),
         case
           when c.owner_id = (select auth.uid()) then null
           when r.correct is not null then e.questions
           else coalesce((select jsonb_agg((q - 'correct') - 'explanation')
                            from jsonb_array_elements(e.questions) q), '[]'::jsonb)
         end,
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

-- 2) Nova submit_class_exam: recebe as RESPOSTAS do aluno (lista, uma por questão, na ordem; o índice
--    da alternativa marcada ou null) e conta os acertos no servidor. Devolve a nota contada e o gabarito
--    (para a tela de correção). A versão antiga, que recebia a nota pronta, é removida.
drop function if exists public.submit_class_exam(uuid, integer);

create or replace function public.submit_class_exam(p_exam uuid, p_answers jsonb)
returns table (correct integer, total integer, gabarito jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e public.class_exams;
  n_total integer;
  n_correct integer;
begin
  if me is null then raise exception 'login'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then raise exception 'bad_answers'; end if;
  select * into e from public.class_exams x where x.id = p_exam;
  if not found or not exists (select 1 from public.class_members cm where cm.class_id = e.class_id and cm.user_id = me) then
    raise exception 'not_member';
  end if;

  n_total := jsonb_array_length(e.questions);
  -- Conta os acertos: a alternativa marcada (p_answers na mesma posição) tem de bater com o "correct" da questão.
  -- Resposta em branco, fora da lista ou que não seja um número não conta.
  n_correct := (
    select count(*)
      from jsonb_array_elements(e.questions) with ordinality as t(q, n)
     where jsonb_typeof(p_answers -> (n - 1)::int) = 'number'
       and jsonb_typeof(q -> 'correct') = 'number'
       and (p_answers ->> (n - 1)::int)::int = (q ->> 'correct')::int
  );

  insert into public.class_exam_results (exam_id, user_id, correct, total)
  values (p_exam, me, n_correct, n_total)
  on conflict (exam_id, user_id) do nothing;

  -- Vale a primeira entrega: devolve a nota que ficou gravada (se já havia uma, é a antiga).
  return query
  select r.correct, r.total, (select jsonb_agg(q -> 'correct') from jsonb_array_elements(e.questions) q)
    from public.class_exam_results r
   where r.exam_id = p_exam and r.user_id = me;
end;
$$;

revoke all on function public.submit_class_exam(uuid, jsonb) from public, anon;
grant execute on function public.submit_class_exam(uuid, jsonb) to authenticated;
