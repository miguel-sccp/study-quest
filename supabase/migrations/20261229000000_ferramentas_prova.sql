-- Study Quest: ferramentas (calculadora, terminal, tradutor, tabuleiro) durante os simulados da turma.
--
-- Por padrão ficam liberadas. O professor pode desligar num simulado da turma; o app do aluno
-- então esconde o botão Ferramentas nessa prova.
-- Só acrescenta: uma coluna nova com valor padrão (liberado) e duas funções novas.
-- Nenhum dado existente é apagado ou alterado, e as funções antigas continuam iguais
-- (as versões anteriores do app seguem funcionando).

alter table public.class_exams add column if not exists tools_allowed boolean not null default true;

-- Quais simulados da turma (que a pessoa vê) estão com as ferramentas desligadas.
create or replace function public.my_class_exam_settings()
returns table (id uuid, tools_allowed boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.tools_allowed
    from public.class_exams e
    join public.classes c on c.id = e.class_id
   where c.owner_id = (select auth.uid())
      or exists (select 1 from public.class_members cm where cm.class_id = e.class_id and cm.user_id = (select auth.uid()))
   order by e.created_at desc
   limit 100;
$$;

-- Professor liga ou desliga as ferramentas num simulado da turma (só o dono da turma).
create or replace function public.set_class_exam_tools(p_exam uuid, p_allowed boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  select e.class_id into cid from public.class_exams e where e.id = p_exam;
  if cid is null or not public.is_class_owner(cid) then raise exception 'not_owner'; end if;
  update public.class_exams set tools_allowed = coalesce(p_allowed, true) where id = p_exam;
end;
$$;

revoke all on function public.my_class_exam_settings(), public.set_class_exam_tools(uuid, boolean) from public, anon;
grant execute on function public.my_class_exam_settings(), public.set_class_exam_tools(uuid, boolean) to authenticated;
