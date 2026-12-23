-- Study Quest: consentimento do responsável para contas de menores de 12 anos (LGPD, art. 14, §1º).
-- APLICAR SÓ NA PUBLICAÇÃO (junto com a função "responsavel" e a página responsavel.html do site).
--
-- * O aluno (ou "só quero estudar") diz se tem 12 anos ou mais. Quem tem menos informa o e-mail de um dos pais
--   ou do responsável. A função "responsavel" manda um e-mail (pelo envio de e-mails do próprio login do Supabase)
--   com um link para a página responsavel.html, onde o responsável autoriza ou não.
-- * Enquanto não houver autorização, o app não usa a conta (nem sincroniza o progresso) e as funções ia e executar
--   recusam pedidos. O aluno pode estudar sem conta, no aparelho.
-- * O responsável fica com uma conta própria no login (criada pelo convite). Assim a conta do filho fica ligada à dele.
-- Tabela nova e uma coluna nova (nula) em account_info: nenhum dado existente muda.

alter table public.account_info add column if not exists under_12 boolean;

create table if not exists public.guardian_consents (
  user_id uuid primary key references auth.users (id) on delete cascade,
  guardian_email text not null check (guardian_email = lower(guardian_email) and char_length(guardian_email) between 6 and 254
    and guardian_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status text not null default 'pendente' check (status in ('pendente', 'confirmado', 'recusado')),
  guardian_id uuid references auth.users (id) on delete set null,
  sends integer not null default 0,
  sends_day date not null default (now() at time zone 'America/Sao_Paulo')::date,
  last_sent_at timestamptz,
  requested_at timestamptz not null default now(),
  answered_at timestamptz
);
alter table public.guardian_consents enable row level security; -- sem políticas: só as funções abaixo
revoke all on public.guardian_consents from public, anon, authenticated;

-- Precisa da autorização e ainda não tem? (usado pelas funções ia/executar e pelo app)
create or replace function public.needs_guardian(p_user uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select a.under_12 from public.account_info a where a.user_id = p_user), false)
     and not exists (select 1 from public.guardian_consents g where g.user_id = p_user and g.status = 'confirmado');
$$;

-- O aluno responde se tem menos de 12 anos. Precisa já ter escolhido o tipo de conta.
create or replace function public.set_under_12(p_under_12 boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_under_12 is null then raise exception 'answer_required'; end if;
  update public.account_info set under_12 = p_under_12, updated_at = now() where user_id = me;
  if not found then raise exception 'role_required'; end if;
end;
$$;

-- Situação para o app: nao_precisa, sem_resposta (não disse a idade), sem_email, pendente, confirmado, recusado.
create or replace function public.my_guardian_status()
returns table (status text, guardian_email text, last_sent_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); a public.account_info; g public.guardian_consents;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into a from public.account_info where user_id = me;
  select * into g from public.guardian_consents where user_id = me;
  if a.user_id is null or a.role = 'professor' then
    return query select 'nao_precisa'::text, null::text, null::timestamptz; return;
  end if;
  if a.under_12 is null then return query select 'sem_resposta'::text, null::text, null::timestamptz; return; end if;
  if not a.under_12 then return query select 'nao_precisa'::text, null::text, null::timestamptz; return; end if;
  if g.user_id is null then return query select 'sem_email'::text, null::text, null::timestamptz; return; end if;
  return query select g.status, g.guardian_email, g.last_sent_at;
end;
$$;

-- Chamado só pela função "responsavel" (chave de serviço): grava o e-mail e conta o envio.
-- Limites: 1 envio a cada 2 minutos e 5 por dia. Trocar o e-mail volta para pendente.
-- Devolve: ok, limite, ja_confirmado, nao_precisa, mesmo_email (o e-mail é o da própria conta).
create or replace function public.guardian_prepare(p_user uuid, p_email text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  e text := lower(trim(p_email));
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  g public.guardian_consents;
begin
  if not coalesce((select a.under_12 from public.account_info a where a.user_id = p_user), false) then return 'nao_precisa'; end if;
  if e = (select lower(u.email) from auth.users u where u.id = p_user) then return 'mesmo_email'; end if;
  select * into g from public.guardian_consents where user_id = p_user for update;
  if g.user_id is null then
    insert into public.guardian_consents (user_id, guardian_email, sends, sends_day, last_sent_at) values (p_user, e, 1, today, now());
    return 'ok';
  end if;
  if g.status = 'confirmado' and g.guardian_email = e then return 'ja_confirmado'; end if;
  if g.last_sent_at > now() - interval '2 minutes' or (g.sends_day = today and g.sends >= 5) then return 'limite'; end if;
  update public.guardian_consents set
    guardian_email = e,
    status = case when g.guardian_email = e then g.status else 'pendente' end,
    guardian_id = case when g.guardian_email = e then g.guardian_id else null end,
    answered_at = case when g.guardian_email = e then g.answered_at else null end,
    sends = case when g.sends_day = today then g.sends + 1 else 1 end,
    sends_day = today,
    last_sent_at = now(),
    requested_at = case when g.guardian_email = e then g.requested_at else now() end
  where user_id = p_user;
  return 'ok';
end;
$$;

-- Página do responsável: mostra o nome da criança só para quem entrou com o e-mail informado.
create or replace function public.guardian_consent_info(p_child uuid)
returns table (child_name text, status text)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.display_name, ''), g.status
  from public.guardian_consents g
  left join public.profiles p on p.id = g.user_id
  where g.user_id = p_child and g.guardian_email = lower((select auth.email()));
$$;

-- O responsável autoriza (true) ou não (false). Devolve false se o e-mail não for o informado.
create or replace function public.guardian_answer(p_child uuid, p_allow boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or p_allow is null then return false; end if;
  update public.guardian_consents set
    status = case when p_allow then 'confirmado' else 'recusado' end,
    guardian_id = (select auth.uid()),
    answered_at = now()
  where user_id = p_child and guardian_email = lower((select auth.email()));
  return found;
end;
$$;

revoke all on function public.needs_guardian(uuid), public.guardian_prepare(uuid, text) from public, anon, authenticated;
revoke all on function public.set_under_12(boolean), public.my_guardian_status(), public.guardian_consent_info(uuid), public.guardian_answer(uuid, boolean) from public, anon;
grant execute on function public.set_under_12(boolean), public.my_guardian_status(), public.guardian_consent_info(uuid), public.guardian_answer(uuid, boolean) to authenticated;
