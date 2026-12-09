-- Study Quest: IA pronta (servidor guarda a chave do Groq e limita o uso por pessoa por dia).
-- Guardamos só quantos pedidos e tokens cada conta usou em cada dia. O texto enviado à IA NÃO é salvo.

create table if not exists public.ai_usage_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default (now() at time zone 'America/Sao_Paulo')::date,
  requests integer not null default 0,
  tokens integer not null default 0,
  primary key (user_id, day)
);

alter table public.ai_usage_daily enable row level security;

-- Cada pessoa só vê o próprio uso (para o app mostrar "hoje: 3 de 30").
drop policy if exists "ver meu uso de IA" on public.ai_usage_daily;
create policy "ver meu uso de IA" on public.ai_usage_daily
  for select to authenticated using (user_id = (select auth.uid()));

grant select on public.ai_usage_daily to authenticated;

-- Reserva um pedido se a pessoa ainda tem cota hoje. Só o servidor (Edge Function) chama.
-- Devolve a linha de hoje já atualizada; ok = false quando a cota acabou.
create or replace function public.ai_reserve(p_user uuid, p_max_requests integer, p_max_tokens integer)
returns table (ok boolean, requests integer, tokens integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  r public.ai_usage_daily;
begin
  insert into public.ai_usage_daily as u (user_id, day) values (p_user, today)
  on conflict (user_id, day) do nothing;
  select * into r from public.ai_usage_daily u where u.user_id = p_user and u.day = today for update;
  if r.requests >= p_max_requests or r.tokens >= p_max_tokens then
    return query select false, r.requests, r.tokens;
    return;
  end if;
  update public.ai_usage_daily u set requests = u.requests + 1
    where u.user_id = p_user and u.day = today
    returning true, u.requests, u.tokens into ok, requests, tokens;
  return next;
end;
$$;

-- Soma os tokens gastos depois que a resposta chega (ou devolve o pedido, se a IA falhou).
create or replace function public.ai_settle(p_user uuid, p_tokens integer, p_refund boolean)
returns void
language sql security definer set search_path = '' as $$
  update public.ai_usage_daily u
     set tokens = u.tokens + greatest(p_tokens, 0),
         requests = greatest(u.requests - (case when p_refund then 1 else 0 end), 0)
   where u.user_id = p_user and u.day = (now() at time zone 'America/Sao_Paulo')::date;
$$;

revoke all on function public.ai_reserve(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.ai_settle(uuid, integer, boolean) from public, anon, authenticated;
grant execute on function public.ai_reserve(uuid, integer, integer) to service_role;
grant execute on function public.ai_settle(uuid, integer, boolean) to service_role;
