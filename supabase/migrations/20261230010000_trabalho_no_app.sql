-- 0.2.11: o aluno entrega o trabalho da turma dentro do app (texto, que pode levar o link do arquivo),
-- do mesmo jeito que a redação. Só troca a função; nenhum dado existente muda.
create or replace function public.submit_activity_essay(p_activity uuid, p_essay text, p_ai jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  a public.class_activities;
begin
  if me is null then raise exception 'login'; end if;
  select * into a from public.class_activities x where x.id = p_activity;
  if not found or a.kind not in ('redacao', 'trabalho') or not exists (select 1 from public.class_members cm where cm.class_id = a.class_id and cm.user_id = me) then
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
