-- Study Quest: o servidor também recusa nome ofensivo.
-- Vale para: nome no cadastro e em profiles.display_name, nome de usuário e apelido do ranking.
-- Só confere quando o nome MUDA. Quem já tem um nome antigo continua entrando, somando XP e mudando o resto do perfil.
-- Não muda, apaga nem suspende nenhuma conta que já existe. Requer 20261222100000_nome_de_usuario.sql.

-- As três listas são as mesmas de apps/desktop/src/lib/names.ts (o teste names.test.ts compara as duas).
create or replace function public.is_offensive_name(p_name text)
returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  short_words constant text[] := array[
    'cu', 'pau', 'pica', 'rola', 'puta', 'puto', 'foda', 'foder', 'fuder', 'fdp', 'vsf', 'pqp', 'tnc', 'krl', 'crl', 'krlh', 'crlh', 'kct', 'pnc',
    'bct', 'xota', 'xana', 'cuzao', 'anus', 'nazi', 'kkk', 'cum', 'fag', 'shit', 'fuck', 'dick', 'cunt', 'bicha', 'corno', 'macaco', 'macaca',
    'crioulo', 'tiziu'
  ];
  long_words constant text[] := array[
    'vtnc', 'vtmnc', 'vtnoc', 'vtmnoc', 'tmnc', 'vsfd', 'tomarnocu', 'tomanocu', 'quepariu', 'caralho', 'buceta', 'boceta', 'porra', 'merda',
    'bosta', 'cacete', 'arrombad', 'desgraca', 'fodase', 'fodido', 'fudido', 'sefoder', 'sefuder', 'filhodaputa', 'filhadaputa', 'vagabund',
    'piranha', 'vadia', 'putinha', 'punheta', 'siririca', 'xoxota', 'piroca', 'viado', 'baitola', 'sapatao', 'traveco', 'nazista', 'hitler',
    'suastica', 'retardad', 'mongoloide', 'aleijad', 'idiota', 'imbecil', 'otario', 'babaca', 'escroto', 'estupr', 'pedofil', 'nigger', 'nigga',
    'faggot', 'bitch', 'whore', 'pussy', 'asshole', 'bastard', 'motherfuck'
  ];
  real_names constant text[] := array[
    'lotario', 'clotario', 'bolotario', 'botario', 'notario', 'schittler', 'porral', 'alvadia', 'avadia', 'niviadonski', 'nieviadonski',
    'neviadonski', 'babacar', 'almerda', 'rolla', 'nazzi', 'picca', 'pirocca', 'xotta'
  ];
  -- Cada letra pode vir esticada; letra dobrada na lista precisa vir dobrada.
  short_re constant text := '(^| )(' || regexp_replace(array_to_string(short_words, '|'), '([a-z])', '\1+', 'g') || ')( |$)';
  long_re constant text := '(' || regexp_replace(array_to_string(long_words, '|'), '([a-z])', '\1+', 'g') || ')';
  plain text;
  reading text;
begin
  plain := lower(regexp_replace(normalize(coalesce(p_name, ''), NFKD), '[\u0300-\u036f]', '', 'g'));
  -- Duas leituras: número no lugar de letra ("c4ralho") e número solto ("vtnc123").
  foreach reading in array array[translate(plain, '0134578@$!', 'oieastbasi'), plain] loop
    reading := trim(regexp_replace(reading, '[^a-z]+', ' ', 'g'));
    reading := regexp_replace(reading, '\m(' || array_to_string(real_names, '|') || ')\M', '', 'g');
    if reading ~ short_re then return true; end if;
    -- "v.t.n.c" vira "vtnc".
    if regexp_replace(reading, '\m([a-z]) (?=[a-z]\M)', '\1', 'g') ~ long_re then return true; end if;
  end loop;
  return false;
end;
$$;
revoke all on function public.is_offensive_name(text) from public, anon, authenticated;

-- PT422: a API devolve este texto com status 422. No cadastro, a biblioteca do Supabase no app só recebe
-- "Database error saving new user", e o app troca por uma frase clara (cloudError em lib/cloud.ts).
create or replace function public.refuse_offensive_name()
returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'PT422', message = 'Esse nome tem palavras ofensivas. Escolha outro nome ou apelido.', detail = 'offensive_name';
end;
$$;
revoke all on function public.refuse_offensive_name() from public, anon, authenticated;

-- Perfil: nome e nome de usuário.
create or replace function public.check_profile_name()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.display_name is distinct from old.display_name) and public.is_offensive_name(new.display_name) then
    perform public.refuse_offensive_name();
  end if;
  if (tg_op = 'INSERT' or new.username is distinct from old.username) and public.is_offensive_name(new.username) then
    perform public.refuse_offensive_name();
  end if;
  return new;
end;
$$;
revoke all on function public.check_profile_name() from public, anon, authenticated;
drop trigger if exists on_profile_name on public.profiles;
create trigger on_profile_name before insert or update of display_name, username on public.profiles
  for each row execute function public.check_profile_name();

-- Ranking: apelido. O app chama join_ranking de novo para somar XP com o MESMO apelido, e isso continua valendo.
create or replace function public.check_ranking_name()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_offensive_name(new.nickname)
     and not exists (select 1 from public.ranking r where r.user_id = new.user_id and r.nickname = new.nickname) then
    perform public.refuse_offensive_name();
  end if;
  return new;
end;
$$;
revoke all on function public.check_ranking_name() from public, anon, authenticated;
drop trigger if exists on_ranking_name on public.ranking;
create trigger on_ranking_name before insert or update of nickname on public.ranking
  for each row execute function public.check_ranking_name();

-- Cadastro sem nome: o nome vem do começo do e-mail. Se ele não passar no filtro, a conta nasce como "Aluno" em vez de ser recusada.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  given text := nullif(trim(new.raw_user_meta_data ->> 'display_name'), '');
  from_email text := nullif(split_part(coalesce(new.email, ''), '@', 1), '');
begin
  if given is null and public.is_offensive_name(from_email) then from_email := null; end if;
  insert into public.profiles (id, display_name) values (new.id, left(coalesce(given, from_email, 'Aluno'), 60));
  return new;
end;
$$;

-- Nome de usuário: devolve 'ofensivo' (o app novo explica; o antigo diz que não deu para salvar).
create or replace function public.set_my_username(p_username text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  u text := lower(trim(coalesce(p_username, '')));
  me uuid := (select auth.uid());
begin
  if me is null then return 'login'; end if;
  if u = '' then
    update public.profiles set username = null where id = me;
    return 'ok';
  end if;
  if u !~ '^[a-z0-9_.]{3,20}$' then return 'invalido'; end if;
  if exists (select 1 from public.profiles p where p.username = u and p.id = me) then return 'ok'; end if;
  if public.is_offensive_name(u) then return 'ofensivo'; end if;
  if exists (select 1 from public.profiles p where p.username = u and p.id <> me) then return 'em_uso'; end if;
  update public.profiles set username = u where id = me;
  return 'ok';
exception when unique_violation then
  return 'em_uso';
end;
$$;
