-- Study Quest: apaga sozinho o que passou do prazo da Política de Privacidade (seção 8).
--
-- Roda todo dia às 3h da manhã de Brasília (06:00 UTC), pelo pg_cron do Supabase.
--   * Registro do Premium por e-mail (premium_access): 5 anos depois de o acesso acabar.
--   * Códigos de presente já usados (premium_codes): 5 anos depois do uso. Os não usados ficam.
--   * Histórico de troca de plano feita pelo dono ou por moderador (plan_changes): 5 anos.
--   * Tentativas de código de presente (premium_code_attempts) e de login (login_attempts): 1 dia.
--
-- ATENÇÃO: esta migração APAGA dados quando roda (só os que já passaram do prazo).
-- Em 30/12/2026 nenhum dado tem mais de 5 anos, então hoje só as tentativas com mais de 1 dia sairiam.
-- Aplicar só com o sim do Miguel.

create or replace function public.limpar_prazos_vencidos()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n_premium integer;
  n_codigos integer;
  n_trocas integer;
  n_tent_codigo integer;
  n_tent_login integer;
begin
  delete from public.premium_access x where x.until < now() - interval '5 years';
  get diagnostics n_premium = row_count;
  delete from public.premium_codes x where x.redeemed_at is not null and x.redeemed_at < now() - interval '5 years';
  get diagnostics n_codigos = row_count;
  delete from public.plan_changes x where x.created_at < now() - interval '5 years';
  get diagnostics n_trocas = row_count;
  delete from public.premium_code_attempts x where x.at < now() - interval '1 day';
  get diagnostics n_tent_codigo = row_count;
  delete from public.login_attempts x where x.at < now() - interval '1 day';
  get diagnostics n_tent_login = row_count;
  return jsonb_build_object('premium', n_premium, 'codigos', n_codigos, 'trocas_de_plano', n_trocas,
                            'tentativas_codigo', n_tent_codigo, 'tentativas_login', n_tent_login);
end $$;
revoke all on function public.limpar_prazos_vencidos() from public, anon, authenticated;

-- Agenda (o mesmo nome substitui a agenda antiga, então rodar de novo não duplica).
create extension if not exists pg_cron;
select cron.schedule('limpar-prazos-vencidos', '0 6 * * *', 'select public.limpar_prazos_vencidos()');
