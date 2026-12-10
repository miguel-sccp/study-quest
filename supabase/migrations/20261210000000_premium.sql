-- Study Quest: plano Premium.
-- Quem compra na Kiwify ganha o Premium no e-mail usado na compra (o webhook "kiwify" grava aqui).
-- Também dá para liberar à mão com códigos (presente, Pix, teste): veja create_premium_codes no fim.
-- Guardamos só: e-mail, plano, até quando vale e o número do pedido. Nada de cartão ou CPF.

create table if not exists public.premium_access (
  email text primary key check (email = lower(email)),
  plan text not null default 'premium' check (plan in ('premium', 'professor')),
  until timestamptz not null,
  source text not null check (source in ('kiwify', 'codigo')),
  ref text,
  updated_at timestamptz not null default now()
);
alter table public.premium_access enable row level security;

-- Cada pessoa só vê o próprio Premium (pelo e-mail da conta).
drop policy if exists "ver meu premium" on public.premium_access;
create policy "ver meu premium" on public.premium_access
  for select to authenticated using (email = lower((select auth.jwt()) ->> 'email'));
grant select on public.premium_access to authenticated;
grant select, insert, update on public.premium_access to service_role;

create table if not exists public.premium_codes (
  code text primary key,
  plan text not null default 'premium' check (plan in ('premium', 'professor')),
  days integer not null check (days between 1 and 3660),
  note text,
  created_at timestamptz not null default now(),
  redeemed_email text,
  redeemed_at timestamptz
);
alter table public.premium_codes enable row level security; -- sem políticas: só as funções abaixo mexem

-- Dá (ou estende) o Premium de um e-mail. Nunca encurta um Premium que já vale mais tempo.
create or replace function public.premium_grant(p_email text, p_until timestamptz, p_plan text, p_source text, p_ref text)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  result timestamptz;
begin
  insert into public.premium_access as a (email, plan, until, source, ref)
  values (lower(trim(p_email)), p_plan, p_until, p_source, p_ref)
  on conflict (email) do update
    set until = greatest(a.until, excluded.until),
        -- Professor inclui o Premium: não rebaixa quem já é professor.
        plan = case when a.plan = 'professor' and a.until > now() then 'professor' else excluded.plan end,
        source = excluded.source, ref = excluded.ref, updated_at = now()
  returning until into result;
  return result;
end;
$$;

-- Reembolso ou chargeback: o Premium acaba na hora.
create or replace function public.premium_revoke(p_email text, p_ref text)
returns void
language sql security definer set search_path = '' as $$
  update public.premium_access set until = least(until, now()), ref = p_ref, updated_at = now()
   where email = lower(trim(p_email));
$$;

-- Plano em vigor de uma conta ('premium', 'professor' ou null = grátis). Usado pela função "ia".
create or replace function public.premium_plan_for(p_user uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select a.plan from public.premium_access a join auth.users u on lower(u.email) = a.email
   where u.id = p_user and a.until > now();
$$;

-- O aluno digita um código no app. Erros: code_not_found, code_used, login.
create or replace function public.redeem_premium_code(p_code text)
returns table (plan text, until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  me text;
  c public.premium_codes;
  base timestamptz;
begin
  select lower(u.email) into me from auth.users u where u.id = (select auth.uid());
  if me is null then raise exception 'login'; end if;
  select * into c from public.premium_codes k where k.code = upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')) for update;
  if not found then raise exception 'code_not_found'; end if;
  if c.redeemed_at is not null then raise exception 'code_used'; end if;
  select greatest(a.until, now()) into base from public.premium_access a where a.email = me;
  base := coalesce(base, now());
  update public.premium_codes k set redeemed_email = me, redeemed_at = now() where k.code = c.code;
  perform public.premium_grant(me, base + make_interval(days => c.days), c.plan, 'codigo', c.code);
  return query select a.plan, a.until from public.premium_access a where a.email = me;
end;
$$;

-- Para o Miguel, no SQL Editor: select * from public.create_premium_codes(5, 30, 'premium', 'presente');
-- Gera códigos de 10 letras/números (sem 0/O/1/I para não confundir). O app aceita com ou sem traço.
create or replace function public.create_premium_codes(p_count integer, p_days integer, p_plan text default 'premium', p_note text default null)
returns setof text
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code text;
  i integer;
  n integer := 0;
begin
  while n < least(p_count, 500) loop
    bytes := extensions.gen_random_bytes(10);
    code := '';
    for i in 0..9 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    insert into public.premium_codes (code, plan, days, note) values (code, p_plan, p_days, p_note) on conflict do nothing;
    if found then
      n := n + 1;
      return next code;
    end if;
  end loop;
end;
$$;

revoke all on function public.premium_grant(text, timestamptz, text, text, text) from public, anon, authenticated;
revoke all on function public.premium_revoke(text, text) from public, anon, authenticated;
revoke all on function public.premium_plan_for(uuid) from public, anon, authenticated;
revoke all on function public.create_premium_codes(integer, integer, text, text) from public, anon, authenticated;
revoke all on function public.redeem_premium_code(text) from public, anon;
grant execute on function public.premium_grant(text, timestamptz, text, text, text) to service_role;
grant execute on function public.premium_revoke(text, text) to service_role;
grant execute on function public.premium_plan_for(uuid) to service_role;
grant execute on function public.redeem_premium_code(text) to authenticated;
