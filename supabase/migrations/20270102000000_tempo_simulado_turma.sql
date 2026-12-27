-- Study Quest: tempo limite (opcional) nos simulados da turma.
--
-- Por padrão não há limite. O professor pode pôr um tempo em minutos; o app do aluno mostra o
-- relógio e entrega sozinho quando o tempo acaba. O controle é no app do aluno: serve para treinar
-- o ritmo, não é uma trava de segurança.
-- Só acrescenta: uma coluna nova (vazia = sem limite) e duas funções novas. Nenhum dado existente é
-- apagado ou alterado, e as versões anteriores do app seguem funcionando.

alter table public.class_exams add column if not exists time_limit_min integer
  check (time_limit_min is null or time_limit_min between 5 and 600);

-- Simulados da turma (que a pessoa vê) que têm tempo limite.
create or replace function public.my_class_exam_limits()
returns table (id uuid, time_limit_min integer)
language sql stable security definer set search_path = '' as $$
  select e.id, e.time_limit_min
    from public.class_exams e
    join public.classes c on c.id = e.class_id
   where e.time_limit_min is not null
     and (c.owner_id = (select auth.uid())
      or exists (select 1 from public.class_members cm where cm.class_id = e.class_id and cm.user_id = (select auth.uid())))
   order by e.created_at desc
   limit 100;
$$;

-- Professor põe, muda ou tira o tempo limite (só o dono da turma).
create or replace function public.set_class_exam_time(p_exam uuid, p_minutes integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  select e.class_id into cid from public.class_exams e where e.id = p_exam;
  if cid is null or not public.is_class_owner(cid) then raise exception 'not_owner'; end if;
  update public.class_exams set time_limit_min = p_minutes where id = p_exam;
end;
$$;

revoke all on function public.my_class_exam_limits(), public.set_class_exam_time(uuid, integer) from public, anon;
grant execute on function public.my_class_exam_limits(), public.set_class_exam_time(uuid, integer) to authenticated;
