-- Study Quest 0.2.3: "Reportar questão".
-- O aluno segura o botão por 5 segundos e conta o motivo (opcional).
--   * Com motivo: a IA revisa a questão no aparelho; se tiver problema, troca por outra. O aviso, a questão,
--     o veredito da IA e se ela foi trocada ficam em question_reports, para melhorar o gerador de questões.
--   * Sem motivo: a questão continua igual e o aviso fica separado em question_reports_no_reason
--     (provavelmente brincadeira; só para olhar depois).
-- Nada vai para fila de moderação humana. Ninguém lê estas tabelas pelo app: só a função report_question grava.
-- Limite: 30 avisos por conta a cada 24 horas (somando as duas tabelas).

create table if not exists public.question_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  question jsonb not null check (jsonb_typeof(question) = 'object' and octet_length(question::text) <= 16384),
  ai_verdict text check (ai_verdict in ('problem', 'ok', 'error')),
  ai_note text check (char_length(ai_note) <= 600),
  replaced boolean not null default false,
  source text check (char_length(source) <= 30),
  created_at timestamptz not null default now()
);
create index if not exists question_reports_user_time on public.question_reports (user_id, created_at desc);
alter table public.question_reports enable row level security; -- sem políticas: só a função
revoke all on public.question_reports from public, anon, authenticated;

create table if not exists public.question_reports_no_reason (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  question jsonb not null check (jsonb_typeof(question) = 'object' and octet_length(question::text) <= 16384),
  source text check (char_length(source) <= 30),
  created_at timestamptz not null default now()
);
create index if not exists question_reports_no_reason_user_time on public.question_reports_no_reason (user_id, created_at desc);
alter table public.question_reports_no_reason enable row level security; -- sem políticas: só a função
revoke all on public.question_reports_no_reason from public, anon, authenticated;

-- Grava um aviso. Devolve {"ok": true, "kind": "reason" | "no_reason"}.
-- Erros: login (sem conta), bad_question (questão vazia ou grande demais), rate_limited (mais de 30 em 24 h).
create or replace function public.report_question(
  p_question jsonb,
  p_reason text default null,
  p_ai_verdict text default null,
  p_ai_note text default null,
  p_replaced boolean default false,
  p_source text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  reason text := nullif(left(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), 500), '');
  verdict text := case when p_ai_verdict in ('problem', 'ok', 'error') then p_ai_verdict end;
  note text := nullif(left(btrim(coalesce(p_ai_note, '')), 600), '');
  src text := nullif(left(btrim(coalesce(p_source, '')), 30), '');
  recent integer;
begin
  if me is null then raise exception 'login'; end if;
  if p_question is null or jsonb_typeof(p_question) <> 'object' or p_question = '{}'::jsonb
     or octet_length(p_question::text) > 16384 then
    raise exception 'bad_question';
  end if;
  -- Um aviso por vez por conta, para o limite valer mesmo com vários pedidos ao mesmo tempo.
  perform pg_advisory_xact_lock(hashtext('report_question'), hashtext(me::text));
  select (select count(*) from public.question_reports r where r.user_id = me and r.created_at > now() - interval '24 hours')
       + (select count(*) from public.question_reports_no_reason n where n.user_id = me and n.created_at > now() - interval '24 hours')
    into recent;
  if recent >= 30 then raise exception 'rate_limited'; end if;

  if reason is null then
    insert into public.question_reports_no_reason (user_id, question, source) values (me, p_question, src);
    return jsonb_build_object('ok', true, 'kind', 'no_reason');
  end if;
  insert into public.question_reports (user_id, reason, question, ai_verdict, ai_note, replaced, source)
  values (me, reason, p_question, verdict, note, (coalesce(p_replaced, false) and coalesce(verdict = 'problem', false)), src);
  return jsonb_build_object('ok', true, 'kind', 'reason');
end;
$$;
revoke all on function public.report_question(jsonb, text, text, text, boolean, text) from public, anon;
grant execute on function public.report_question(jsonb, text, text, text, boolean, text) to authenticated;
