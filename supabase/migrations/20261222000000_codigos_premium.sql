-- Study Quest: códigos de presente do Premium mais seguros.
-- * O banco guarda só o hash (SHA-256) de cada código, nunca o código.
-- * Códigos de 12 letras/números (60 bits), mostrados como XXXX-XXXX-XXXX.
-- * Cada conta tem limite de tentativas erradas (5 a cada 15 minutos, 20 por dia),
--   para ninguém descobrir códigos chutando.
-- A tabela premium_codes estava vazia quando esta migração foi escrita (nenhum código existente muda).

create extension if not exists pgcrypto with schema extensions;

do $$
begin
  if exists (select 1 from public.premium_codes) then
    raise exception 'premium_codes não está vazia: converta os códigos existentes antes';
  end if;
end $$;

alter table public.premium_codes drop constraint if exists premium_codes_pkey;
alter table public.premium_codes drop column if exists code;
alter table public.premium_codes add column if not exists code_hash text;
alter table public.premium_codes alter column code_hash set not null;
alter table public.premium_codes add constraint premium_codes_pkey primary key (code_hash);
alter table public.premium_codes drop constraint if exists premium_codes_hash_check;
alter table public.premium_codes add constraint premium_codes_hash_check check (code_hash ~ '^[0-9a-f]{64}$');

-- Tentativas erradas por conta (só as funções abaixo mexem).
create table if not exists public.premium_code_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists premium_code_attempts_user_at on public.premium_code_attempts (user_id, at desc);
alter table public.premium_code_attempts enable row level security; -- sem políticas
revoke all on public.premium_code_attempts from public, anon, authenticated;

create or replace function public.premium_code_hash(p_code text)
returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex');
$$;

-- Resgate. Nunca dá erro (exceção desfaria o registro da tentativa): devolve
-- {"ok":true,"plan":...,"until":...} ou {"ok":false,"erro":"login|limite|nao_encontrado|usado"}.
create or replace function public.resgatar_codigo_premium(p_code text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  me text;
  c public.premium_codes;
  base timestamptz;
  r public.premium_access;
begin
  select lower(u.email) into me from auth.users u where u.id = uid;
  if me is null then return jsonb_build_object('ok', false, 'erro', 'login'); end if;

  if (select count(*) from public.premium_code_attempts a where a.user_id = uid and a.at > now() - interval '15 minutes') >= 5
     or (select count(*) from public.premium_code_attempts a where a.user_id = uid and a.at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('ok', false, 'erro', 'limite');
  end if;

  select * into c from public.premium_codes k where k.code_hash = public.premium_code_hash(p_code) for update;
  if not found then
    insert into public.premium_code_attempts (user_id) values (uid);
    return jsonb_build_object('ok', false, 'erro', 'nao_encontrado');
  end if;
  if c.redeemed_at is not null then
    insert into public.premium_code_attempts (user_id) values (uid);
    return jsonb_build_object('ok', false, 'erro', 'usado');
  end if;

  select greatest(a.until, now()) into base from public.premium_access a where a.email = me;
  base := coalesce(base, now());
  update public.premium_codes k set redeemed_email = me, redeemed_at = now() where k.code_hash = c.code_hash;
  perform public.premium_grant(me, base + make_interval(days => c.days), c.plan, 'codigo', 'codigo:' || left(c.code_hash, 8));
  select * into r from public.premium_access a where a.email = me;
  return jsonb_build_object('ok', true, 'plan', r.plan, 'until', r.until);
end;
$$;

-- Versões antigas do app (até a 0.1.19) chamam esta. Sem erro: código inválido devolve nenhuma linha,
-- e o app antigo mostra "Não foi possível ativar o código". Passa pelo mesmo limite de tentativas.
create or replace function public.redeem_premium_code(p_code text)
returns table (plan text, until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  res jsonb := public.resgatar_codigo_premium(p_code);
begin
  if (res ->> 'ok')::boolean then
    return query select res ->> 'plan', (res ->> 'until')::timestamptz;
  end if;
end;
$$;

-- Para o dono, no SQL Editor: select * from public.create_premium_codes(20, 365, 'premium', 'presente');
-- Mostra cada código UMA vez; o banco guarda só o hash. Anote os códigos na hora.
drop function if exists public.create_premium_codes(integer, integer, text, text);
create function public.create_premium_codes(p_count integer, p_days integer, p_plan text default 'premium', p_note text default null)
returns setof text
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  raw text;
  i integer;
  n integer := 0;
begin
  while n < least(p_count, 500) loop
    bytes := extensions.gen_random_bytes(12);
    raw := '';
    for i in 0..11 loop
      raw := raw || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    insert into public.premium_codes (code_hash, plan, days, note)
    values (public.premium_code_hash(raw), p_plan, p_days, p_note) on conflict do nothing;
    if found then
      n := n + 1;
      return next substr(raw, 1, 4) || '-' || substr(raw, 5, 4) || '-' || substr(raw, 9, 4);
    end if;
  end loop;
end;
$$;

revoke all on function public.premium_code_hash(text) from public, anon, authenticated;
revoke all on function public.create_premium_codes(integer, integer, text, text) from public, anon, authenticated;
revoke all on function public.resgatar_codigo_premium(text) from public, anon;
revoke all on function public.redeem_premium_code(text) from public, anon;
grant execute on function public.resgatar_codigo_premium(text) to authenticated;
grant execute on function public.redeem_premium_code(text) to authenticated;
