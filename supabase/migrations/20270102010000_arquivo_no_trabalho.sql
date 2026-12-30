-- Study Quest: arquivo na entrega do trabalho da turma (PDF, foto ou Word, até 10 MB).
--
-- Fica no bucket privado "entregas", em <atividade>/<aluno>/<arquivo>. Só quem entregou e o dono da
-- turma conseguem abrir. Depois da nota, o aluno não envia outro (igual ao texto), mas sempre pode
-- apagar o seu; o professor apaga junto com a atividade ou a turma.
-- Só acrescenta: um bucket, duas funções e as regras dele. Nenhum dado existente é apagado ou alterado.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('entregas', 'entregas', false, 10485760, array[
  'application/pdf', 'image/jpeg', 'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

-- O aluno pode pôr ou tirar arquivo: a pasta é dele, ele está na turma, e ainda não tem nota.
create or replace function public.can_send_work_file(p_name text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(p_name, '/', 2) = (select auth.uid())::text
     and split_part(p_name, '/', 3) <> ''
     and split_part(p_name, '/', 4) = ''
     and exists (
       select 1 from public.class_activities a
         join public.class_members cm on cm.class_id = a.class_id and cm.user_id = (select auth.uid())
        where a.id::text = split_part(p_name, '/', 1) and a.kind <> 'aula'
          and not exists (select 1 from public.class_activity_marks m
                           where m.activity_id = a.id and m.user_id = (select auth.uid()) and m.grade is not null));
$$;

-- Quem abre: o próprio aluno e o dono da turma daquela atividade.
create or replace function public.can_read_work_file(p_name text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(p_name, '/', 2) = (select auth.uid())::text
      or exists (select 1 from public.class_activities a
                  where a.id::text = split_part(p_name, '/', 1) and public.is_class_owner(a.class_id));
$$;
-- Meus arquivos entregues (para apagar tudo junto com a conta).
create or replace function public.my_work_files()
returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
   where o.bucket_id = 'entregas' and split_part(o.name, '/', 2) = (select auth.uid())::text;
$$;
-- Arquivos entregues numa turma ou numa atividade dela (para o professor apagar junto).
create or replace function public.class_work_files(p_class uuid, p_activity uuid)
returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
    join public.class_activities a on a.id::text = split_part(o.name, '/', 1)
   where o.bucket_id = 'entregas' and a.class_id = p_class and public.is_class_owner(p_class)
     and (p_activity is null or a.id = p_activity);
$$;
revoke all on function public.class_work_files(uuid, uuid) from public, anon;
grant execute on function public.class_work_files(uuid, uuid) to authenticated;
revoke all on function public.my_work_files() from public, anon;
grant execute on function public.my_work_files() to authenticated;

revoke all on function public.can_send_work_file(text), public.can_read_work_file(text) from public, anon;
grant execute on function public.can_send_work_file(text), public.can_read_work_file(text) to authenticated;

drop policy if exists "entregas: enviar" on storage.objects;
create policy "entregas: enviar" on storage.objects for insert to authenticated
  with check (bucket_id = 'entregas' and public.can_send_work_file(name));
drop policy if exists "entregas: tirar" on storage.objects;
create policy "entregas: tirar" on storage.objects for delete to authenticated
  using (bucket_id = 'entregas' and public.can_read_work_file(name));
drop policy if exists "entregas: ver" on storage.objects;
create policy "entregas: ver" on storage.objects for select to authenticated
  using (bucket_id = 'entregas' and public.can_read_work_file(name));
