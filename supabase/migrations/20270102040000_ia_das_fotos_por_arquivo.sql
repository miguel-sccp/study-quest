-- IA das fotos: a decisão só vale para o arquivo que a IA olhou.
-- Só cria funções novas; não muda nenhum dado.

create or replace function public.photo_file_version(p_user uuid) returns text
language sql stable security definer set search_path to ''
as $$ select o.version from storage.objects o where o.bucket_id = 'fotos' and o.name = p_user::text || '/foto.jpg' $$;

-- Se o arquivo mudou depois que a IA baixou, a resposta é ignorada e a foto segue pendente (o envio da foto nova pede outra análise).
create or replace function public.ai_review_photo_file(p_user uuid, p_status text, p_verdict text, p_version text) returns text
language plpgsql security definer set search_path to ''
as $$
declare
  v text;
begin
  -- Trava o arquivo até o fim: uma troca ao mesmo tempo espera, e o gatilho on_photo_file_changed volta a foto para pendente.
  select o.version into v from storage.objects o where o.bucket_id = 'fotos' and o.name = p_user::text || '/foto.jpg' for update;
  if p_version is null or v is distinct from p_version then return 'pendente'; end if;
  return public.ai_review_photo(p_user, p_status, p_verdict);
end;
$$;

revoke all on function public.photo_file_version(uuid) from public, anon, authenticated;
revoke all on function public.ai_review_photo_file(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.photo_file_version(uuid) to service_role;
grant execute on function public.ai_review_photo_file(uuid, text, text, text) to service_role;
