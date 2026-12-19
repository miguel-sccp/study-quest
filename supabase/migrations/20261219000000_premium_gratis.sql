-- Study Quest: Premium grátis enquanto a Kiwify não está ligada.
-- Com free_enabled = true, quem tem conta toca em "Ativar Premium grátis" no app e ganha free_days de Premium
-- (pode ativar de novo quando quiser, para estender). Nada é cobrado.
--
-- Para ligar a venda depois (Kiwify), no SQL Editor:
--   update public.premium_config set free_enabled = false;
-- O app volta a mostrar "Assinar Premium" e quem ativou de graça fica com o Premium até a data que já tinha.
-- Para tirar o Premium grátis de todo mundo na hora:
--   update public.premium_access set until = least(until, now()) where source = 'gratis';

create table if not exists public.premium_config (
  id boolean primary key default true check (id),
  free_enabled boolean not null default true,
  free_days integer not null default 30 check (free_days between 1 and 366),
  updated_at timestamptz not null default now()
);
alter table public.premium_config enable row level security;
insert into public.premium_config (id) values (true) on conflict (id) do nothing;

-- O app lê só para saber se o Premium grátis está ligado. Ninguém de fora altera.
drop policy if exists "ler config do premium" on public.premium_config;
create policy "ler config do premium" on public.premium_config for select to anon, authenticated using (true);
grant select on public.premium_config to anon, authenticated;

-- Nova origem 'gratis', para separar quem ganhou de graça de quem pagou ou usou código.
alter table public.premium_access drop constraint if exists premium_access_source_check;
alter table public.premium_access add constraint premium_access_source_check check (source in ('kiwify', 'codigo', 'gratis'));

-- O aluno toca em "Ativar Premium grátis". Erros: login, free_off.
create or replace function public.claim_free_premium()
returns table (plan text, until timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  me text;
  cfg public.premium_config;
begin
  select lower(u.email) into me from auth.users u where u.id = (select auth.uid());
  if me is null then raise exception 'login'; end if;
  select * into cfg from public.premium_config k where k.id;
  if not found or not cfg.free_enabled then raise exception 'free_off'; end if;
  -- Quem já tem Premium pago ou por código fica como está (não vira 'gratis').
  if not exists (select 1 from public.premium_access a where a.email = me and a.until > now() and a.source <> 'gratis') then
    perform public.premium_grant(me, now() + make_interval(days => cfg.free_days), 'premium', 'gratis', 'gratis');
  end if;
  return query select a.plan, a.until from public.premium_access a where a.email = me;
end;
$$;

revoke all on function public.claim_free_premium() from public, anon;
grant execute on function public.claim_free_premium() to authenticated;
