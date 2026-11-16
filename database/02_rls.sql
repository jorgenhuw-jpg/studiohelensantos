-- ============================================================================
-- STUDIO HELEN SANTOS — 02. SEGURANÇA (RLS) E GUARDAS DE NEGÓCIO
-- Programador Jorge Rodrigues - 15/11/2026.
-- Executar depois de 01_schema.sql.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper: a requisição atual pertence à administradora?
-- SECURITY DEFINER para consultar public.users sem recursão de RLS.
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ----------------------------------------------------------------------------
-- Guarda: cliente não pode escalar privilégio nem mexer em multa.
-- (auth.uid() nulo = SQL Editor / service_role, que precisam poder promover admin.)
-- ----------------------------------------------------------------------------
create or replace function public.guard_user_self_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if new.id is distinct from old.id then
    raise exception 'Não é permitido alterar o identificador do usuário.';
  end if;

  if new.role is distinct from old.role then
    raise exception 'Não é permitido alterar o perfil de acesso.';
  end if;

  if new.pending_fine_amount is distinct from old.pending_fine_amount then
    raise exception 'Não é permitido alterar o valor de multa pendente.';
  end if;

  if new.email is distinct from old.email then
    raise exception 'O e-mail só pode ser alterado pela administradora.';
  end if;

  if new.created_at is distinct from old.created_at then
    raise exception 'Não é permitido alterar a data de criação.';
  end if;

  return new;
end;
$$;

drop trigger if exists users_guard_self_update on public.users;
create trigger users_guard_self_update
  before update on public.users
  for each row execute function public.guard_user_self_update();

-- ----------------------------------------------------------------------------
-- Guarda: ao criar agendamento, a cliente NÃO define preços/status/término.
-- O banco recalcula subtotal, multa, total e horário final a partir dos serviços.
-- ----------------------------------------------------------------------------
create or replace function public.prepare_client_appointment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subtotal numeric(10, 2);
  v_duration integer;
  v_fine numeric(10, 2);
  v_active_count integer;
begin
  -- Admin / SQL Editor mantêm controle total (agendamento manual).
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if new.client_id is distinct from auth.uid() then
    raise exception 'Você só pode agendar para o seu próprio perfil.';
  end if;

  select count(*)
    into v_active_count
  from public.services
  where id = any(new.service_ids) and is_active;

  if v_active_count <> cardinality(new.service_ids) then
    raise exception 'Um ou mais serviços selecionados estão indisponíveis.';
  end if;

  select coalesce(sum(price), 0), coalesce(sum(duration_minutes), 0)
    into v_subtotal, v_duration
  from public.services
  where id = any(new.service_ids) and is_active;

  select coalesce(pending_fine_amount, 0)
    into v_fine
  from public.users
  where id = auth.uid();

  new.status := 'scheduled';
  new.services_subtotal := coalesce(v_subtotal, 0);
  new.fine_included := coalesce(v_fine, 0);
  new.total_price := coalesce(v_subtotal, 0) + coalesce(v_fine, 0);
  new.end_time := new.start_time + make_interval(mins => coalesce(v_duration, 0)::integer);

  return new;
end;
$$;

drop trigger if exists appointments_prepare_client on public.appointments;
create trigger appointments_prepare_client
  before insert on public.appointments
  for each row execute function public.prepare_client_appointment();

-- ----------------------------------------------------------------------------
-- Guarda: cliente só pode confirmar, cancelar ou remarcar o próprio agendamento.
-- ----------------------------------------------------------------------------
create or replace function public.guard_client_appointment_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if new.client_id is distinct from old.client_id
     or new.service_ids is distinct from old.service_ids
     or new.services_subtotal is distinct from old.services_subtotal
     or new.fine_included is distinct from old.fine_included
     or new.total_price is distinct from old.total_price
     or new.notes is distinct from old.notes
     or new.created_at is distinct from old.created_at then
    raise exception 'A cliente não pode alterar serviços, valores ou observações do agendamento.';
  end if;

  if old.status in ('completed', 'no_show', 'canceled') then
    raise exception 'Este agendamento não pode mais ser alterado pela cliente.';
  end if;

  if new.status not in ('scheduled', 'confirmed', 'canceled') then
    raise exception 'Status de agendamento inválido para a cliente.';
  end if;

  -- Remarcação: o término é recalculado com base na duração dos serviços.
  if new.start_time is distinct from old.start_time
     or new.end_time is distinct from old.end_time then
    new.end_time := new.start_time + make_interval(
      mins => (
        select coalesce(sum(duration_minutes), 0)::integer
        from public.services
        where id = any(old.service_ids)
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_guard_client_update on public.appointments;
create trigger appointments_guard_client_update
  before update on public.appointments
  for each row execute function public.guard_client_appointment_update();

-- ============================================================================
-- RLS
-- ============================================================================
alter table public.users enable row level security;
alter table public.services enable row level security;
alter table public.salon_settings enable row level security;
alter table public.appointments enable row level security;
alter table public.expenses enable row level security;
alter table public.blocked_slots enable row level security;
alter table public.anamnesis enable row level security;
alter table public.loyalty_cards enable row level security;

-- ------------------------------- users --------------------------------------
drop policy if exists "users_select_own_or_admin" on public.users;
create policy "users_select_own_or_admin"
  on public.users for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "users_insert_self_or_admin" on public.users;
create policy "users_insert_self_or_admin"
  on public.users for insert to authenticated
  with check (
    public.is_admin()
    or (id = auth.uid() and role = 'client' and pending_fine_amount = 0)
  );

drop policy if exists "users_update_own_or_admin" on public.users;
create policy "users_update_own_or_admin"
  on public.users for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists "users_delete_admin" on public.users;
create policy "users_delete_admin"
  on public.users for delete to authenticated
  using (public.is_admin());

-- ------------------------------ services ------------------------------------
drop policy if exists "services_select_active_or_admin" on public.services;
create policy "services_select_active_or_admin"
  on public.services for select to authenticated
  using (is_active or public.is_admin());

drop policy if exists "services_insert_admin" on public.services;
create policy "services_insert_admin"
  on public.services for insert to authenticated
  with check (public.is_admin());

drop policy if exists "services_update_admin" on public.services;
create policy "services_update_admin"
  on public.services for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "services_delete_admin" on public.services;
create policy "services_delete_admin"
  on public.services for delete to authenticated
  using (public.is_admin());

-- --------------------------- salon_settings ---------------------------------
drop policy if exists "salon_settings_select_authenticated" on public.salon_settings;
create policy "salon_settings_select_authenticated"
  on public.salon_settings for select to authenticated
  using (true);

drop policy if exists "salon_settings_insert_admin" on public.salon_settings;
create policy "salon_settings_insert_admin"
  on public.salon_settings for insert to authenticated
  with check (public.is_admin());

drop policy if exists "salon_settings_update_admin" on public.salon_settings;
create policy "salon_settings_update_admin"
  on public.salon_settings for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "salon_settings_delete_admin" on public.salon_settings;
create policy "salon_settings_delete_admin"
  on public.salon_settings for delete to authenticated
  using (public.is_admin());

-- ----------------------------- appointments ---------------------------------
drop policy if exists "appointments_select_own_or_admin" on public.appointments;
create policy "appointments_select_own_or_admin"
  on public.appointments for select to authenticated
  using (client_id = auth.uid() or public.is_admin());

drop policy if exists "appointments_insert_own_or_admin" on public.appointments;
create policy "appointments_insert_own_or_admin"
  on public.appointments for insert to authenticated
  with check (
    public.is_admin()
    or (client_id = auth.uid() and status = 'scheduled')
  );

drop policy if exists "appointments_update_own_or_admin" on public.appointments;
create policy "appointments_update_own_or_admin"
  on public.appointments for update to authenticated
  using (client_id = auth.uid() or public.is_admin())
  with check (client_id = auth.uid() or public.is_admin());

drop policy if exists "appointments_delete_admin" on public.appointments;
create policy "appointments_delete_admin"
  on public.appointments for delete to authenticated
  using (public.is_admin());

-- -------------------------------- expenses ----------------------------------
drop policy if exists "expenses_select_admin" on public.expenses;
create policy "expenses_select_admin"
  on public.expenses for select to authenticated
  using (public.is_admin());

drop policy if exists "expenses_insert_admin" on public.expenses;
create policy "expenses_insert_admin"
  on public.expenses for insert to authenticated
  with check (public.is_admin() and admin_id = auth.uid());

drop policy if exists "expenses_update_admin" on public.expenses;
create policy "expenses_update_admin"
  on public.expenses for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "expenses_delete_admin" on public.expenses;
create policy "expenses_delete_admin"
  on public.expenses for delete to authenticated
  using (public.is_admin());

-- ----------------------------- blocked_slots --------------------------------
drop policy if exists "blocked_slots_select_authenticated" on public.blocked_slots;
create policy "blocked_slots_select_authenticated"
  on public.blocked_slots for select to authenticated
  using (true);

drop policy if exists "blocked_slots_insert_admin" on public.blocked_slots;
create policy "blocked_slots_insert_admin"
  on public.blocked_slots for insert to authenticated
  with check (public.is_admin());

drop policy if exists "blocked_slots_update_admin" on public.blocked_slots;
create policy "blocked_slots_update_admin"
  on public.blocked_slots for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "blocked_slots_delete_admin" on public.blocked_slots;
create policy "blocked_slots_delete_admin"
  on public.blocked_slots for delete to authenticated
  using (public.is_admin());

-- ------------------------------- anamnesis ----------------------------------
drop policy if exists "anamnesis_select_own_or_admin" on public.anamnesis;
create policy "anamnesis_select_own_or_admin"
  on public.anamnesis for select to authenticated
  using (client_id = auth.uid() or public.is_admin());

drop policy if exists "anamnesis_insert_own_or_admin" on public.anamnesis;
create policy "anamnesis_insert_own_or_admin"
  on public.anamnesis for insert to authenticated
  with check (client_id = auth.uid() or public.is_admin());

drop policy if exists "anamnesis_update_own_or_admin" on public.anamnesis;
create policy "anamnesis_update_own_or_admin"
  on public.anamnesis for update to authenticated
  using (client_id = auth.uid() or public.is_admin())
  with check (client_id = auth.uid() or public.is_admin());

drop policy if exists "anamnesis_delete_admin" on public.anamnesis;
create policy "anamnesis_delete_admin"
  on public.anamnesis for delete to authenticated
  using (public.is_admin());

-- ----------------------------- loyalty_cards --------------------------------
drop policy if exists "loyalty_cards_select_own_or_admin" on public.loyalty_cards;
create policy "loyalty_cards_select_own_or_admin"
  on public.loyalty_cards for select to authenticated
  using (client_id = auth.uid() or public.is_admin());

drop policy if exists "loyalty_cards_insert_admin" on public.loyalty_cards;
create policy "loyalty_cards_insert_admin"
  on public.loyalty_cards for insert to authenticated
  with check (public.is_admin());

drop policy if exists "loyalty_cards_update_admin" on public.loyalty_cards;
create policy "loyalty_cards_update_admin"
  on public.loyalty_cards for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "loyalty_cards_delete_admin" on public.loyalty_cards;
create policy "loyalty_cards_delete_admin"
  on public.loyalty_cards for delete to authenticated
  using (public.is_admin());
