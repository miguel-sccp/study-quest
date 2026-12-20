-- Terminalzinho: quantas vezes cada conta rodou código no servidor por dia (limite contra abuso).
-- Só a função "executar" (service_role) mexe aqui; o código do aluno não é guardado.
create table if not exists public.code_runs_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  runs integer not null default 0,
  primary key (user_id, day)
);
alter table public.code_runs_daily enable row level security;
revoke all on public.code_runs_daily from anon, authenticated;

create or replace function public.code_run_reserve(p_user uuid, p_max integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  n integer;
begin
  insert into public.code_runs_daily as c (user_id, day, runs) values (p_user, today, 1)
  on conflict (user_id, day) do update set runs = c.runs + 1
  where c.runs < p_max
  returning c.runs into n;
  if n is null then
    select runs into n from public.code_runs_daily where user_id = p_user and day = today;
    return jsonb_build_object('ok', false, 'runs', n);
  end if;
  return jsonb_build_object('ok', true, 'runs', n);
end;
$$;
revoke all on function public.code_run_reserve(uuid, integer) from public, anon, authenticated;
grant execute on function public.code_run_reserve(uuid, integer) to service_role;
