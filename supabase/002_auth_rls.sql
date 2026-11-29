-- =============================================================================
-- Mimo — Migración 002: Aislamiento por usuario (Supabase Auth + RLS)
-- Ejecutar en Supabase SQL Editor si ya habías ejecutado 001_initial_schema.sql
-- =============================================================================

alter table public.plants
  add column if not exists user_id uuid default auth.uid() references auth.users(id) on delete cascade;

create index if not exists idx_plants_user_id
  on public.plants (user_id, created_at desc);

alter table public.plants enable row level security;
alter table public.substrate_components enable row level security;
alter table public.care_logs enable row level security;

-- Eliminar políticas abiertas anteriores del MVP
drop policy if exists "Allow full access for authenticated or anon MVP" on public.plants;
drop policy if exists "Allow full access for authenticated or anon MVP" on public.substrate_components;
drop policy if exists "Allow full access for authenticated or anon MVP" on public.care_logs;

-- Políticas estrictas por usuario autenticado
drop policy if exists "Users manage own plants" on public.plants;
create policy "Users manage own plants"
  on public.plants for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own substrates" on public.substrate_components;
create policy "Users manage own substrates"
  on public.substrate_components for all
  to authenticated
  using (
    exists (
      select 1
      from public.plants p
      where p.id = plant_id
        and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.plants p
      where p.id = plant_id
        and p.user_id = auth.uid()
    )
  );

drop policy if exists "Users manage own care logs" on public.care_logs;
create policy "Users manage own care logs"
  on public.care_logs for all
  to authenticated
  using (
    exists (
      select 1
      from public.plants p
      where p.id = plant_id
        and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.plants p
      where p.id = plant_id
        and p.user_id = auth.uid()
    )
  );
