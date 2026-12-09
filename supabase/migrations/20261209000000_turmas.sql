-- Study Quest: contas, turmas e trilhas publicadas.
-- O progresso dos alunos NÃO vem para o servidor: fica só no aparelho de cada um.
-- Dados pessoais guardados: e-mail (no Auth) e nome de exibição. Nada mais.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  created_at timestamptz not null default now()
);
create index classes_owner_idx on public.classes (owner_id);

create table public.class_members (
  class_id uuid not null references public.classes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
create index class_members_user_idx on public.class_members (user_id);

create table public.class_tracks (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  package jsonb not null check (octet_length(package::text) < 5000000),
  version integer not null default 1,
  published_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index class_tracks_class_idx on public.class_tracks (class_id);
create index class_tracks_published_by_idx on public.class_tracks (published_by);

-- ── Funções auxiliares (evitam recursão nas políticas) ──────────────────────
create function public.is_class_owner(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes c where c.id = cid and c.owner_id = (select auth.uid()));
$$;

create function public.is_class_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class_members m where m.class_id = cid and m.user_id = (select auth.uid()));
$$;

create function public.shares_class_with_me(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.class_members m join public.classes c on c.id = m.class_id
    where (c.owner_id = (select auth.uid()) and m.user_id = uid)
       or (m.user_id = (select auth.uid()) and c.owner_id = uid)
  );
$$;

-- Perfil criado junto com a conta (nome vem do cadastro).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), 'Aluno'), 60));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Cria uma turma com código único de 6 caracteres (sem letras que confundem: O/0, I/1).
create function public.create_class(class_name text) returns public.classes
language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
  result public.classes;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  if (select count(*) from public.classes where owner_id = (select auth.uid())) >= 50 then
    raise exception 'too_many_classes';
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

-- Entra numa turma pelo código. Devolve a turma (id, nome) ou erro 'class_not_found'.
create function public.join_class(class_code text) returns table (id uuid, name text)
language plpgsql security definer set search_path = '' as $$
declare
  found public.classes;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  select * into found from public.classes c where c.code = upper(trim(class_code));
  if found.id is null then raise exception 'class_not_found'; end if;
  if found.owner_id <> (select auth.uid()) then
    insert into public.class_members (class_id, user_id) values (found.id, (select auth.uid()))
    on conflict do nothing;
  end if;
  return query select found.id, found.name;
end;
$$;

-- LGPD: a pessoa apaga a própria conta e tudo o que é dela (turmas, trilhas publicadas, participações).
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  delete from auth.users where id = (select auth.uid());
end;
$$;

revoke execute on function public.create_class(text), public.join_class(text), public.delete_my_account(),
  public.is_class_owner(uuid), public.is_class_member(uuid), public.shares_class_with_me(uuid), public.handle_new_user()
  from public, anon;
grant execute on function public.create_class(text), public.join_class(text), public.delete_my_account(),
  public.is_class_owner(uuid), public.is_class_member(uuid), public.shares_class_with_me(uuid)
  to authenticated;

-- ── Segurança por linha ─────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.class_tracks enable row level security;

create policy "ver o próprio perfil e de quem está na mesma turma" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or public.shares_class_with_me(id));
create policy "editar o próprio perfil" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "ver turmas que criei ou de que participo" on public.classes
  for select to authenticated using (owner_id = (select auth.uid()) or public.is_class_member(id));
create policy "dono renomeia a turma" on public.classes
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "dono apaga a turma" on public.classes
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy "ver participações minhas ou das minhas turmas" on public.class_members
  for select to authenticated using (user_id = (select auth.uid()) or public.is_class_owner(class_id));
create policy "sair da turma ou remover aluno" on public.class_members
  for delete to authenticated using (user_id = (select auth.uid()) or public.is_class_owner(class_id));

create policy "ver trilhas das minhas turmas" on public.class_tracks
  for select to authenticated using (public.is_class_owner(class_id) or public.is_class_member(class_id));
create policy "dono publica trilha" on public.class_tracks
  for insert to authenticated with check (public.is_class_owner(class_id) and published_by = (select auth.uid()));
create policy "dono atualiza trilha" on public.class_tracks
  for update to authenticated using (public.is_class_owner(class_id)) with check (public.is_class_owner(class_id));
create policy "dono remove trilha" on public.class_tracks
  for delete to authenticated using (public.is_class_owner(class_id));

revoke all on public.profiles, public.classes, public.class_members, public.class_tracks from anon;

-- Projetos novos do Supabase não dão acesso às tabelas automaticamente: as regras acima (RLS)
-- decidem QUAIS linhas cada pessoa vê; estes GRANTs liberam O QUE o usuário logado pode fazer.
grant select, update on public.profiles to authenticated;
grant select, update, delete on public.classes to authenticated;
grant select, delete on public.class_members to authenticated;
grant select, insert, update, delete on public.class_tracks to authenticated;
