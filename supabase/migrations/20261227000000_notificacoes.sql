-- Notificações (0.2.4): o app confere de tempos em tempos se o professor lançou nota nova.
-- Só leitura, só as notas do próprio aluno, e só nas turmas em que o professor ligou as notas
-- (a mesma regra do class_board). Não muda nenhuma tabela nem dado existente.
create or replace function public.my_class_grades()
returns table (activity_id uuid, class_name text, title text, grade numeric, points numeric)
language sql stable security definer set search_path = '' as $$
  select a.id, c.name, a.title, g.grade, a.points
    from public.class_activities a
    join public.classes c on c.id = a.class_id
    join public.class_members cm on cm.class_id = a.class_id and cm.user_id = (select auth.uid())
    join public.class_settings st on st.class_id = a.class_id and st.grades_enabled
    cross join lateral (select public.activity_grade(a, (select auth.uid())) as grade) g
   where a.created_at > now() - interval '180 days'
     and g.grade is not null
   order by a.created_at desc
   limit 200;
$$;
revoke all on function public.my_class_grades() from public, anon;
grant execute on function public.my_class_grades() to authenticated;
