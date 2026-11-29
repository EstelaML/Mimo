-- =============================================================================
-- Botánica Hogar — Script de creación de tablas para Supabase (PostgreSQL)
-- Ejecutar en Supabase SQL Editor (https://supabase.com/dashboard)
-- =============================================================================

-- Extensión para generación de UUIDs
create extension if not exists "pgcrypto";

-- Enum para niveles de luz interior
do $$
begin
  if not exists (select 1 from pg_type where typname = 'light_level_enum') then
    create type public.light_level_enum as enum (
      'Luz directa',
      'Indirecta brillante',
      'Indirecta media',
      'Sombra parcial'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'care_log_type_enum') then
    create type public.care_log_type_enum as enum (
      'watering',
      'fertilizing',
      'medication'
    );
  end if;
end
$$;

-- 1. Tabla principal de plantas
create table if not exists public.plants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  common_name text not null,
  botanical_name text,
  location text not null,
  room_category text not null default 'Salón',
  light_level public.light_level_enum not null default 'Indirecta brillante',
  humidity_percent integer not null default 50 check (humidity_percent between 5 and 100),
  image_url text,
  avatar_key text not null default 'monstera',
  watering_frequency_days integer not null default 7 check (watering_frequency_days >= 1),
  fertilizing_frequency_days integer not null default 30 check (fertilizing_frequency_days >= 1),
  last_watered_at timestamptz,
  last_fertilized_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_plants_user_id
  on public.plants (user_id, created_at desc);

-- 2. Tabla de composición del sustrato (porcentajes por planta)
create table if not exists public.substrate_components (
  id uuid primary key default gen_random_uuid(),
  plant_id uuid not null references public.plants(id) on delete cascade,
  ingredient_name text not null,
  percentage integer not null check (percentage between 1 and 100),
  color_hex text not null default '#4A7C59',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_substrate_components_plant_id
  on public.substrate_components (plant_id, sort_order);

-- 3. Tabla de bitácora e historial de cuidados (riegos, fertilizaciones, medicaciones)
create table if not exists public.care_logs (
  id uuid primary key default gen_random_uuid(),
  plant_id uuid not null references public.plants(id) on delete cascade,
  care_type public.care_log_type_enum not null,
  performed_at timestamptz not null default now(),
  fertilizer_name text,
  pest_or_issue text,
  product_name text,
  dosage text,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_care_logs_plant_performed
  on public.care_logs (plant_id, performed_at desc);

create index if not exists idx_care_logs_type_performed
  on public.care_logs (care_type, performed_at desc);

-- Trigger automático para mantener updated_at en plants
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_plants_updated_at on public.plants;
create trigger trg_plants_updated_at
  before update on public.plants
  for each row
  execute function public.set_updated_at();

-- Trigger para validar que la suma de porcentajes del sustrato no exceda 100%
-- (La validación exacta del 100% para mezclas completas se refuerza también en la capa de aplicación)
create or replace function public.check_substrate_percentage_sum()
returns trigger
language plpgsql
as $$
declare
  total_pct integer;
begin
  select coalesce(sum(percentage), 0)
    into total_pct
    from public.substrate_components
   where plant_id = coalesce(new.plant_id, old.plant_id);

  if total_pct > 100 then
    raise exception '%',
      format(
        'La suma del sustrato para la planta %s no puede superar el 100%% (actual: %s%%)',
        coalesce(new.plant_id, old.plant_id),
        total_pct
      );
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_substrate_sum_check on public.substrate_components;
create trigger trg_substrate_sum_check
  after insert or update on public.substrate_components
  for each row
  execute function public.check_substrate_percentage_sum();

-- Habilitar Row Level Security (RLS)
alter table public.plants enable row level security;
alter table public.substrate_components enable row level security;
alter table public.care_logs enable row level security;

-- Políticas estrictas por usuario: cada usuario solo ve y modifica sus propias plantas
drop policy if exists "Allow full access for authenticated or anon MVP" on public.plants;
drop policy if exists "Users manage own plants" on public.plants;
create policy "Users manage own plants"
  on public.plants for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Allow full access for authenticated or anon MVP" on public.substrate_components;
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

drop policy if exists "Allow full access for authenticated or anon MVP" on public.care_logs;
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
