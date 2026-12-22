-- Study Quest 0.2.3: tela de início depois de criar a conta.
-- A pessoa diz se é professor, aluno ou "só quero estudar". O professor escolhe a escola num catálogo,
-- ou digita em "Outra" quando não acha. Só tabelas e funções novas.
--
-- Catálogo: começa com algumas escolas; uma escola digitada em "Outra" entra no catálogo sozinha quando
-- 3 contas diferentes digitam o mesmo nome (assim ninguém precisa aprovar nada à mão, e nome com erro de uma
-- pessoa só não aparece para os outros).

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 160),
  city text not null default '' check (char_length(city) <= 80),
  uf text not null default '' check (uf = '' or uf ~ '^[A-Z]{2}$'),
  key text not null unique, -- nome normalizado (sem acento, minúsculo) + cidade
  listed boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.schools enable row level security;
revoke all on public.schools from public, anon, authenticated;

create table if not exists public.account_info (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('professor', 'aluno', 'estudante')),
  school_id uuid references public.schools (id) on delete set null,
  school_name text check (school_name is null or char_length(school_name) <= 160),
  -- Série do aluno: f1-5 (1º ao 5º ano), f6..f9 (6º ao 9º ano), 1/2/3 (série do médio) ou faculdade.
  grade text constraint account_info_grade_check check (grade is null or grade in ('f1-5', 'f6', 'f7', 'f8', 'f9', '1', '2', '3', 'faculdade')),
  updated_at timestamptz not null default now()
);
alter table public.account_info enable row level security;
revoke all on public.account_info from public, anon, authenticated;

create or replace function public.school_key(p_name text, p_city text)
returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(translate(trim(coalesce(p_name, '')) || '|' || trim(coalesce(p_city, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'), '\s+', ' ', 'g'));
$$;

insert into public.schools (name, city, uf, key) values
  ('Senac (Serviço Nacional de Aprendizagem Comercial)', '', '', public.school_key('Senac (Serviço Nacional de Aprendizagem Comercial)', '')),
  ('Senai', '', '', public.school_key('Senai', '')),
  ('Sesi', '', '', public.school_key('Sesi', '')),
  ('Etec (Centro Paula Souza)', '', 'SP', public.school_key('Etec (Centro Paula Souza)', '')),
  ('Instituto Federal (IF)', '', '', public.school_key('Instituto Federal (IF)', '')),
  ('Colégio Guarulhos', 'Guarulhos', 'SP', public.school_key('Colégio Guarulhos', 'Guarulhos'))
on conflict (key) do nothing;

-- Busca no catálogo (só as listadas), até 20 resultados.
create or replace function public.search_schools(p_query text)
returns table (id uuid, name text, city text, uf text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.city, s.uf from public.schools s
   where s.listed and char_length(trim(coalesce(p_query, ''))) >= 2
     and s.key like '%' || rtrim(public.school_key(p_query, ''), '|') || '%'
   order by s.name limit 20;
$$;

-- Salva o tipo de conta. Aluno: a série (obrigatória). Professor: p_school (do catálogo) ou p_other (nome em "Outra").
-- "Só quero estudar" (estudante): nada mais.
create or replace function public.set_account_info(p_role text, p_school uuid, p_other text, p_city text, p_grade text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  sid uuid;
  sname text;
  k text;
  n integer;
begin
  if me is null then raise exception 'login'; end if;
  if p_role not in ('professor', 'aluno', 'estudante') then raise exception 'bad_role'; end if;
  if p_role = 'aluno' and (p_grade is null or p_grade not in ('f1-5', 'f6', 'f7', 'f8', 'f9', '1', '2', '3', 'faculdade')) then raise exception 'grade_required'; end if;
  if p_role = 'professor' then
    sid := p_school;
    if sid is not null then
      select s.name into sname from public.schools s where s.id = sid and s.listed;
      if sname is null then raise exception 'school_not_found'; end if;
    elsif char_length(trim(coalesce(p_other, ''))) between 2 and 160 then
      sname := left(regexp_replace(trim(p_other), '\s+', ' ', 'g'), 160);
      k := public.school_key(sname, p_city);
      select s.id into sid from public.schools s where s.key = k;
      if sid is null then
        insert into public.schools (name, city, key, listed) values (sname, left(trim(coalesce(p_city, '')), 80), k, false)
        on conflict (key) do nothing returning id into sid;
        if sid is null then select s.id into sid from public.schools s where s.key = k; end if;
      end if;
    else
      raise exception 'school_required';
    end if;
  end if;
  insert into public.account_info as a (user_id, role, school_id, school_name, grade)
  values (me, p_role, sid, sname, case when p_role = 'aluno' then p_grade end)
  on conflict (user_id) do update set role = excluded.role, school_id = excluded.school_id, school_name = excluded.school_name,
    grade = excluded.grade, updated_at = now();
  -- Escola digitada por 3 contas diferentes entra no catálogo.
  if sid is not null then
    select count(*) into n from public.account_info a where a.school_id = sid;
    if n >= 3 then update public.schools set listed = true where id = sid and not listed; end if;
  end if;
end;
$$;

create or replace function public.my_account_info()
returns table (role text, school_name text, grade text)
language sql stable security definer set search_path = '' as $$
  select a.role, a.school_name, a.grade from public.account_info a where a.user_id = (select auth.uid());
$$;

revoke all on function public.school_key(text, text) from public, anon, authenticated;
revoke all on function public.search_schools(text), public.set_account_info(text, uuid, text, text, text), public.my_account_info() from public, anon;
grant execute on function public.search_schools(text), public.set_account_info(text, uuid, text, text, text), public.my_account_info() to authenticated;
