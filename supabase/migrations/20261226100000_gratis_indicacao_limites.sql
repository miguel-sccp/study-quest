-- Study Quest 0.2.3: Premium de boas-vindas, "Chame um amigo" e limites do plano grátis de quem cria turma.
-- APLICAR SÓ NA PUBLICAÇÃO DA 0.2.3 (não antes).
--
-- 1. Conta nova ganha welcome_days (7) dias de Premium, uma vez por e-mail (mesmo apagando e criando a conta de novo).
--    Quem já tem acesso valendo (pago, código, professor) fica como está.
-- 2. Chame um amigo: cada conta tem um código. O amigo digita o código uma vez, nos 7 primeiros dias da conta dele.
--    Quando esse amigo vira assinante pagante (Kiwify), quem indicou ganha referral_days (30) dias de Premium,
--    uma vez por amigo (por e-mail). Enquanto a venda está desligada, nada é dado.
-- 3. Plano grátis de quem cria turma (lê public.teacher_config): até free_max_classes turmas e até free_max_students
--    alunos por turma. Com o plano Professor (ou a conta do dono do app), turmas e alunos sem limite (trava de segurança: 1000 turmas).
--
-- Ajustes no SQL Editor:
--   update public.premium_config set welcome_days = 0;     -- desliga o Premium de boas-vindas
--   update public.premium_config set referral_days = 0;    -- desliga a recompensa por indicação
--   update public.teacher_config set free_max_classes = 1, free_max_students = 30;

-- ── Configuração ────────────────────────────────────────────────────────────
alter table public.premium_config add column if not exists welcome_days integer not null default 7;
alter table public.premium_config add column if not exists referral_days integer not null default 30;
alter table public.premium_config drop constraint if exists premium_config_welcome_days_check;
alter table public.premium_config add constraint premium_config_welcome_days_check check (welcome_days between 0 and 366);
alter table public.premium_config drop constraint if exists premium_config_referral_days_check;
alter table public.premium_config add constraint premium_config_referral_days_check check (referral_days between 0 and 366);

-- Hash do e-mail (guardamos só o hash para lembrar quem já ganhou, mesmo depois de apagar a conta).
create or replace function public.email_sha256(p_email text)
returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(lower(trim(coalesce(p_email, ''))), 'UTF8')), 'hex');
$$;

-- Estende o Premium de um e-mail em p_days dias. Se já vale, soma ao fim (e mantém plano e origem);
-- se não vale, começa agora como 'gratis'. Nunca encurta.
create or replace function public.premium_extend(p_email text, p_days integer, p_ref text)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  me text := lower(trim(p_email));
  cur public.premium_access;
  result timestamptz;
begin
  if me is null or me = '' or coalesce(p_days, 0) <= 0 then return null; end if;
  select * into cur from public.premium_access a where a.email = me for update;
  if found and cur.until > now() then
    update public.premium_access a set until = cur.until + make_interval(days => p_days), updated_at = now()
     where a.email = me returning a.until into result;
  else
    result := public.premium_grant(me, now() + make_interval(days => p_days), 'premium', 'gratis', p_ref);
  end if;
  return result;
end;
$$;

-- ── 1. Premium de boas-vindas ───────────────────────────────────────────────
create table if not exists public.premium_welcome (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  granted_at timestamptz not null default now()
);
alter table public.premium_welcome enable row level security; -- sem políticas: só as funções
revoke all on public.premium_welcome from public, anon, authenticated;

create or replace function public.grant_welcome_premium(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me text;
  days integer;
begin
  select lower(trim(u.email)) into me from auth.users u where u.id = p_user;
  if me is null or me = '' then return; end if;
  select c.welcome_days into days from public.premium_config c where c.id;
  if coalesce(days, 0) <= 0 then return; end if;
  -- Uma vez por e-mail.
  insert into public.premium_welcome (email_hash) values (public.email_sha256(me)) on conflict do nothing;
  if not found then return; end if;
  -- Quem já tem acesso valendo (pago, código, professor) fica como está.
  if exists (select 1 from public.premium_access a where a.email = me and a.until > now()) then return; end if;
  perform public.premium_grant(me, now() + make_interval(days => days), 'premium', 'gratis', 'boas-vindas');
end;
$$;

-- Roda quando o perfil nasce (junto com a conta). Um erro aqui nunca impede o cadastro.
create or replace function public.on_profile_welcome()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform public.grant_welcome_premium(new.id);
  exception when others then
    raise warning 'premium de boas-vindas: %', sqlerrm;
  end;
  return new;
end;
$$;
drop trigger if exists on_profile_welcome_premium on public.profiles;
create trigger on_profile_welcome_premium after insert on public.profiles
  for each row execute function public.on_profile_welcome();

-- ── 2. Chame um amigo ───────────────────────────────────────────────────────
create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{7}$'),
  created_at timestamptz not null default now()
);
alter table public.referral_codes enable row level security; -- sem políticas: só as funções
revoke all on public.referral_codes from public, anon, authenticated;

create table if not exists public.referrals (
  referred_id uuid primary key references auth.users (id) on delete cascade,
  referrer_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  rewarded_at timestamptz,
  check (referred_id <> referrer_id)
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);
alter table public.referrals enable row level security; -- sem políticas: só as funções
revoke all on public.referrals from public, anon, authenticated;

-- Recompensas já dadas, pelo hash do e-mail do amigo: cada amigo rende recompensa uma vez só.
create table if not exists public.referral_rewards (
  referred_email_hash text primary key check (referred_email_hash ~ '^[0-9a-f]{64}$'),
  referrer_id uuid references auth.users (id) on delete set null,
  days integer not null,
  rewarded_at timestamptz not null default now()
);
create index if not exists referral_rewards_referrer_idx on public.referral_rewards (referrer_id);
alter table public.referral_rewards enable row level security; -- sem políticas: só as funções
revoke all on public.referral_rewards from public, anon, authenticated;

-- Meu código de convite (cria na primeira vez). 7 letras/números, sem 0/O/1/I. Erro: login.
create or replace function public.my_referral_code()
returns text
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  uid uuid := (select auth.uid());
  c text;
  bytes bytea;
  i integer;
begin
  if uid is null then raise exception 'login'; end if;
  select r.code into c from public.referral_codes r where r.user_id = uid;
  if c is not null then return c; end if;
  loop
    bytes := extensions.gen_random_bytes(7);
    c := '';
    for i in 0..6 loop
      c := c || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    insert into public.referral_codes (user_id, code) values (uid, c) on conflict do nothing;
    if found then return c; end if;
    -- Outro pedido criou o código ao mesmo tempo, ou o código sorteado já existe: confere e tenta de novo.
    select r.code into c from public.referral_codes r where r.user_id = uid;
    if c is not null then return c; end if;
  end loop;
end;
$$;

-- Dá a recompensa a quem indicou, se o amigo já é assinante pagante e ainda não rendeu recompensa.
create or replace function public.referral_reward_for(p_referred uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.referrals;
  friend text;
  referrer_email text;
  days integer;
begin
  select * into r from public.referrals x where x.referred_id = p_referred and x.rewarded_at is null for update;
  if not found then return; end if;
  select lower(trim(u.email)) into friend from auth.users u where u.id = p_referred;
  if friend is null or friend = '' then return; end if;
  if not exists (select 1 from public.premium_access a where a.email = friend and a.source = 'kiwify' and a.until > now()) then return; end if;
  select c.referral_days into days from public.premium_config c where c.id;
  if coalesce(days, 0) <= 0 then return; end if;
  update public.referrals x set rewarded_at = now() where x.referred_id = p_referred;
  insert into public.referral_rewards (referred_email_hash, referrer_id, days) values (public.email_sha256(friend), r.referrer_id, days)
  on conflict do nothing;
  if not found then return; end if; -- esse e-mail já rendeu recompensa antes (conta apagada e criada de novo)
  select lower(trim(u.email)) into referrer_email from auth.users u where u.id = r.referrer_id;
  perform public.premium_extend(referrer_email, days, 'indicacao');
end;
$$;

-- O amigo digita o código. Erros: login, referral_used, referral_too_late, referral_not_found, referral_own, referral_loop.
create or replace function public.use_referral_code(p_code text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  clean text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  created timestamptz;
  owner uuid;
begin
  if uid is null then raise exception 'login'; end if;
  if exists (select 1 from public.referrals x where x.referred_id = uid) then raise exception 'referral_used'; end if;
  select coalesce(u.created_at, p.created_at) into created
    from auth.users u left join public.profiles p on p.id = u.id where u.id = uid;
  if created is null or created < now() - interval '7 days' then raise exception 'referral_too_late'; end if;
  select r.user_id into owner from public.referral_codes r where r.code = clean;
  if owner is null then raise exception 'referral_not_found'; end if;
  if owner = uid then raise exception 'referral_own'; end if;
  if exists (select 1 from public.referrals x where x.referred_id = owner and x.referrer_id = uid) then raise exception 'referral_loop'; end if;
  insert into public.referrals (referred_id, referrer_id) values (uid, owner) on conflict (referred_id) do nothing;
  if not found then raise exception 'referral_used'; end if;
  -- Se o amigo já assinou antes de digitar o código, a recompensa sai agora.
  perform public.referral_reward_for(uid);
  return true;
end;
$$;

-- Tudo do "Chame um amigo" para a tela de Configurações. Erro: login.
create or replace function public.my_referral_status()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  created timestamptz;
begin
  if uid is null then raise exception 'login'; end if;
  select coalesce(u.created_at, p.created_at) into created
    from auth.users u left join public.profiles p on p.id = u.id where u.id = uid;
  return jsonb_build_object(
    'code', public.my_referral_code(),
    'invited', (select count(*) from public.referrals x where x.referrer_id = uid),
    'rewarded', (select count(*) from public.referrals x where x.referrer_id = uid and x.rewarded_at is not null),
    'used_code', exists (select 1 from public.referrals x where x.referred_id = uid),
    'can_use_until', created + interval '7 days',
    'reward_days', coalesce((select c.referral_days from public.premium_config c where c.id), 0)
  );
end;
$$;

-- Quando um amigo indicado vira assinante pagante (o webhook da Kiwify grava source = 'kiwify'), quem indicou ganha.
-- Um erro aqui nunca derruba a gravação do pagamento.
create or replace function public.on_premium_paid()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
begin
  if new.until > now() then
    select u.id into uid from auth.users u where lower(u.email) = new.email limit 1;
    if uid is not null then
      begin
        perform public.referral_reward_for(uid);
      exception when others then
        raise warning 'recompensa por indicação: %', sqlerrm;
      end;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists on_premium_paid_referral on public.premium_access;
create trigger on_premium_paid_referral after insert or update on public.premium_access
  for each row when (new.source = 'kiwify') execute function public.on_premium_paid();

-- ── 3. Limites do plano grátis de quem cria turma ───────────────────────────
-- Igual à original (20261209000000_turmas.sql), com o limite do plano grátis.
create or replace function public.create_class(class_name text) returns public.classes
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
  result public.classes;
  max_free integer;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  if coalesce(public.has_teacher_plan((select auth.uid())), false) then
    if (select count(*) from public.classes where owner_id = (select auth.uid())) >= 1000 then
      raise exception 'too_many_classes';
    end if;
  else
    select k.free_max_classes into max_free from public.teacher_config k where k.id;
    if (select count(*) from public.classes where owner_id = (select auth.uid())) >= coalesce(max_free, 1) then
      raise exception 'free_class_limit';
    end if;
  end if;
  loop
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    begin
      insert into public.classes (owner_id, name, code)
      values ((select auth.uid()), trim(class_name), new_code)
      returning * into result;
      return result;
    exception when unique_violation then
      -- código repetido: tenta outro
    end;
  end loop;
end;
$$;

-- Igual à original, mas a turma de quem não tem o plano Professor aceita até free_max_students alunos.
-- Quem já é da turma pode "entrar" de novo sem erro.
create or replace function public.join_class(class_code text) returns table (id uuid, name text)
language plpgsql security definer set search_path = '' as $$
declare
  found public.classes;
  max_free integer;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  select * into found from public.classes c where c.code = upper(trim(class_code));
  if found.id is null then raise exception 'class_not_found'; end if;
  if found.owner_id <> (select auth.uid())
     and not exists (select 1 from public.class_members m where m.class_id = found.id and m.user_id = (select auth.uid())) then
    if not coalesce(public.has_teacher_plan(found.owner_id), false) then
      perform 1 from public.classes c where c.id = found.id for update; -- uma entrada por vez nesta turma
      select k.free_max_students into max_free from public.teacher_config k where k.id;
      if (select count(*) from public.class_members m where m.class_id = found.id) >= coalesce(max_free, 30) then
        raise exception 'class_full';
      end if;
    end if;
    insert into public.class_members (class_id, user_id) values (found.id, (select auth.uid()))
    on conflict do nothing;
  end if;
  return query select found.id, found.name;
end;
$$;

-- ── Permissões ──────────────────────────────────────────────────────────────
revoke all on function public.email_sha256(text), public.premium_extend(text, integer, text),
  public.grant_welcome_premium(uuid), public.on_profile_welcome(), public.referral_reward_for(uuid),
  public.on_premium_paid() from public, anon, authenticated;
revoke all on function public.my_referral_code(), public.use_referral_code(text), public.my_referral_status() from public, anon;
grant execute on function public.my_referral_code(), public.use_referral_code(text), public.my_referral_status() to authenticated;
revoke execute on function public.create_class(text), public.join_class(text) from public, anon;
grant execute on function public.create_class(text), public.join_class(text) to authenticated;
