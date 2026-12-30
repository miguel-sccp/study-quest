-- Prova da turma corrigida no servidor. PASSO 2: aplicar só DEPOIS que a versão nova saiu pra Windows, Mac, Linux e Android.
-- Quem ainda estiver na versão antiga continua vendo a lista e as notas, mas pra começar ou entregar prova precisa atualizar.
-- Enquanto este passo não for aplicado, o jeito antigo continua aberto.

create or replace function public.my_class_exams()
returns table(id uuid, class_id uuid, class_name text, title text, kind text, areas text[], due date, created_at timestamptz,
              is_owner boolean, questions jsonb, my_correct integer, my_total integer, done_count bigint, avg_pct numeric)
language sql stable security definer set search_path to ''
as $$
  select v.id, v.class_id, v.class_name, v.title, v.kind, v.areas, v.due, v.created_at, v.is_owner,
         case when v.is_owner then null when v.my_total is null then '[]'::jsonb else v.questions end,
         v.my_correct, v.my_total, v.done_count, v.avg_pct
    from public.my_class_exams_v2() v
   order by v.created_at desc;
$$;

create or replace function public.submit_class_exam(p_exam uuid, p_correct integer)
returns void
language plpgsql security definer set search_path to ''
as $$
begin
  raise exception 'Atualize o Study Quest para entregar esta prova.';
end;
$$;
