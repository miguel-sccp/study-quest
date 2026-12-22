-- Study Quest 0.2.3: "Empenho" no plano Professor.
-- O professor marca cada aluno como empenhado, não empenhado ou sem opinião formada.
-- Só o professor da turma vê. O aluno nunca vê (não há função nem política que devolva isso a ele).
create table if not exists public.class_engagement (
  class_id uuid not null references public.classes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  value text not null check (value in ('empenhado', 'nao_empenhado', 'sem_opiniao')),
  updated_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
alter table public.class_engagement enable row level security; -- sem políticas: só as funções abaixo
revoke all on public.class_engagement from public, anon, authenticated;

create or replace function public.set_student_engagement(p_class uuid, p_user uuid, p_value text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_teacher(p_class);
  if not exists (select 1 from public.class_members cm where cm.class_id = p_class and cm.user_id = p_user) then raise exception 'not_member'; end if;
  if p_value is null or p_value = 'sem_opiniao' then
    delete from public.class_engagement where class_id = p_class and user_id = p_user;
  else
    insert into public.class_engagement as e (class_id, user_id, value) values (p_class, p_user, p_value)
    on conflict (class_id, user_id) do update set value = excluded.value, updated_at = now();
  end if;
end;
$$;

create or replace function public.class_engagement_for(p_class uuid)
returns table (user_id uuid, value text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_teacher(p_class);
  return query select e.user_id, e.value from public.class_engagement e where e.class_id = p_class;
end;
$$;

revoke all on function public.set_student_engagement(uuid, uuid, text), public.class_engagement_for(uuid) from public, anon;
grant execute on function public.set_student_engagement(uuid, uuid, text), public.class_engagement_for(uuid) to authenticated;
