-- ============================================================================
-- STUDIO HELEN SANTOS — 01. ESQUEMA BASE
-- Programador Jorge Rodrigues
-- Executar no SQL Editor do Supabase, em um projeto novo, nesta ordem:
--   01_schema.sql  ->  02_rls.sql  ->  03_seed.sql  ->  04_storage.sql
--
-- O script é idempotente: pode ser reexecutado sem duplicar estruturas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Tipos enumerados
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'user_role' and n.nspname = 'public'
  ) then
    create type public.user_role as enum ('client', 'admin');
  end if;

  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'appointment_status' and n.nspname = 'public'
  ) then
    create type public.appointment_status as enum (
      'scheduled',  -- aguardando confirmação da cliente
      'confirmed',  -- cliente clicou em "Confirmar Presença"
      'completed',  -- atendimento concluído (gera ponto de fidelidade)
      'canceled',
      'no_show'     -- não compareceu (pode gerar multa)
    );
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- users (perfil espelhando auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null,
  role public.user_role not null default 'client',
  whatsapp text,
  cpf text,
  birth_date date,
  pending_fine_amount numeric(10, 2) not null default 0
    check (pending_fine_amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint users_cpf_digits check (cpf is null or cpf ~ '^[0-9]{11}$'),
  constraint users_birth_date_valid check (
    birth_date is null or birth_date > date '1900-01-01'
  )
);

comment on table public.users is
  'Perfil de clientes e administradora. O id espelha auth.users(id).';
comment on column public.users.cpf is
  'Somente dígitos (11). Máscara é aplicada na interface.';
comment on column public.users.pending_fine_amount is
  'Multa pendente acumulada (R$). Somada ao próximo agendamento e abatida ao concluir.';

-- CPF único apenas quando preenchido (cliente pode existir antes de completar o cadastro).
create unique index if not exists users_cpf_unique
  on public.users (cpf)
  where cpf is not null;

create unique index if not exists users_email_unique
  on public.users (lower(email))
  where email <> '';

-- ----------------------------------------------------------------------------
-- services
-- ----------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in ('Depilação', 'Sobrancelhas')),
  description text,
  price numeric(10, 2) not null default 0 check (price >= 0),
  duration_minutes integer not null
    check (duration_minutes > 0 and duration_minutes <= 480),
  return_cycle_days integer
    check (return_cycle_days is null or return_cycle_days > 0),
  before_after_images text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint services_category_name_key unique (category, name)
);

comment on column public.services.duration_minutes is
  'Duração do serviço em minutos. Obrigatório e usado no cálculo de horários.';
comment on column public.services.return_cycle_days is
  'Dias até o lembrete de retorno/recompra (card inteligente da Home).';
comment on column public.services.before_after_images is
  'Caminhos no bucket privado service-images (Storage); o app gera URLs assinadas na leitura.';

create index if not exists services_category_idx
  on public.services (category)
  where is_active;

-- ----------------------------------------------------------------------------
-- salon_settings (linha única)
-- ----------------------------------------------------------------------------
create table if not exists public.salon_settings (
  id uuid primary key default gen_random_uuid(),
  -- Formato: { "monday": { "enabled": bool, "open": "HH:MM", "close": "HH:MM",
  --                        "break_start": "HH:MM" | null, "break_end": "HH:MM" | null }, ... }
  working_days jsonb not null default '{}'::jsonb,
  cleaning_interval_minutes integer not null default 10
    check (cleaning_interval_minutes between 0 and 120),
  cancellation_free_hours integer not null default 24
    check (cancellation_free_hours between 0 and 720),
  no_show_fine_enabled boolean not null default false,
  no_show_fine_amount numeric(10, 2) not null default 0
    check (no_show_fine_amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.salon_settings is
  'Configuração do salão. Deve existir exatamente uma linha.';

-- Garante a linha única de configuração.
create unique index if not exists salon_settings_singleton_idx
  on public.salon_settings ((true));

-- ----------------------------------------------------------------------------
-- appointments
-- ----------------------------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.users (id) on delete cascade,
  service_ids uuid[] not null default '{}',
  services_subtotal numeric(10, 2) not null default 0
    check (services_subtotal >= 0),
  fine_included numeric(10, 2) not null default 0
    check (fine_included >= 0),
  total_price numeric(10, 2) not null default 0
    check (total_price >= 0),
  start_time timestamptz not null,
  end_time timestamptz not null,
  status public.appointment_status not null default 'scheduled',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_time_valid check (end_time > start_time),
  constraint appointments_services_not_empty check (cardinality(service_ids) > 0),
  constraint appointments_total_consistent check (
    total_price = services_subtotal + fine_included
  )
);

comment on column public.appointments.service_ids is
  'Array de services.id. Integridade validada por trigger (não é FK de array).';
comment on column public.appointments.fine_included is
  'Parte da multa pendente efetivamente cobrada neste agendamento.';
comment on column public.appointments.end_time is
  'Calculado a partir da soma de duration_minutes dos serviços (clientes).';

create index if not exists appointments_client_idx
  on public.appointments (client_id, start_time desc);

create index if not exists appointments_start_time_idx
  on public.appointments (start_time);

create index if not exists appointments_status_idx
  on public.appointments (status);

-- Impede overbooking: dois atendimentos ativos não podem se sobrepor.
-- Premissa: um único profissional/sala. Se o salão tiver atendimentos paralelos,
-- remova esta constraint e trate concorrência por profissional.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'appointments_no_overlap'
      and conrelid = 'public.appointments'::regclass
  ) then
    alter table public.appointments
      add constraint appointments_no_overlap
      exclude using gist (tstzrange(start_time, end_time) with &&)
      where (status in ('scheduled', 'confirmed'));
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- expenses
-- ----------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.users (id) on delete restrict,
  description text not null,
  category text not null
    check (category in ('Insumos', 'Aluguel', 'Equipamentos', 'Descartáveis', 'Outros')),
  amount numeric(10, 2) not null check (amount > 0),
  expense_date date not null default current_date,
  payment_method text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_date_idx
  on public.expenses (expense_date desc);

create index if not exists expenses_category_idx
  on public.expenses (category);

-- ----------------------------------------------------------------------------
-- blocked_slots
-- ----------------------------------------------------------------------------
create table if not exists public.blocked_slots (
  id uuid primary key default gen_random_uuid(),
  start_time timestamptz not null,
  end_time timestamptz not null,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint blocked_slots_time_valid check (end_time > start_time)
);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'blocked_slots_no_overlap'
      and conrelid = 'public.blocked_slots'::regclass
  ) then
    alter table public.blocked_slots
      add constraint blocked_slots_no_overlap
      exclude using gist (tstzrange(start_time, end_time) with &&);
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- anamnesis (uma ficha por cliente, editável)
-- ----------------------------------------------------------------------------
create table if not exists public.anamnesis (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique references public.users (id) on delete cascade,
  uses_acids boolean not null default false,
  allergies text,
  is_pregnant boolean not null default false,
  skin_observations text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- loyalty_cards (um cartão por cliente)
-- ----------------------------------------------------------------------------
create table if not exists public.loyalty_cards (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique references public.users (id) on delete cascade,
  points integer not null default 0 check (points >= 0),
  total_completed integer not null default 0 check (total_completed >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- updated_at automático
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'users',
    'services',
    'salon_settings',
    'appointments',
    'expenses',
    'blocked_slots',
    'anamnesis',
    'loyalty_cards'
  ]
  loop
    execute format(
      'drop trigger if exists %I_set_updated_at on public.%I',
      t, t
    );
    execute format(
      'create trigger %I_set_updated_at
         before update on public.%I
         for each row execute function public.set_updated_at()',
      t, t
    );
  end loop;
end
$$;

-- ----------------------------------------------------------------------------
-- Validação dos serviços do agendamento (array de FKs)
-- ----------------------------------------------------------------------------
create or replace function public.assert_appointment_services()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_missing integer;
  v_total integer;
  v_distinct integer;
begin
  select count(*) into v_total from unnest(new.service_ids);
  select count(distinct s.id) into v_distinct from unnest(new.service_ids) as s(id);

  if v_total <> v_distinct then
    raise exception 'O agendamento contém serviços duplicados.';
  end if;

  select count(*) into v_missing
  from unnest(new.service_ids) as s(id)
  where not exists (select 1 from public.services sv where sv.id = s.id);

  if v_missing > 0 then
    raise exception 'Um ou mais serviços do agendamento não existem.';
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_assert_services on public.appointments;
create trigger appointments_assert_services
  before insert or update of service_ids on public.appointments
  for each row execute function public.assert_appointment_services();

-- ----------------------------------------------------------------------------
-- Criação automática do perfil ao registrar em auth.users
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, name, email, role)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      ''
    ),
    coalesce(new.email, ''),
    'client'
  )
  on conflict (id) do nothing;

  insert into public.loyalty_cards (client_id)
  values (new.id)
  on conflict (client_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Backfill para usuários que já existiam antes deste script.
insert into public.users (id, name, email)
select
  u.id,
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''),
  coalesce(u.email, '')
from auth.users u
on conflict (id) do nothing;

insert into public.loyalty_cards (client_id)
select u.id from public.users u
on conflict (client_id) do nothing;
