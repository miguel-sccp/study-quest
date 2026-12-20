-- Progresso pela conta (0.1.18): uma cópia do progresso de cada conta,
-- para abrir igual em qualquer aparelho. Cada conta só lê e grava a dela.
create table if not exists public.progress_sync (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  schema_version integer not null default 1,
  device text,
  updated_at timestamptz not null default now(),
  constraint progress_sync_tamanho check (pg_column_size(data) <= 2000000)
);

alter table public.progress_sync enable row level security;

create policy "progresso: ler o meu" on public.progress_sync
  for select to authenticated using (user_id = (select auth.uid()));
create policy "progresso: criar o meu" on public.progress_sync
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "progresso: atualizar o meu" on public.progress_sync
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "progresso: apagar o meu" on public.progress_sync
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.progress_sync from anon;
grant select, insert, update, delete on public.progress_sync to authenticated;
