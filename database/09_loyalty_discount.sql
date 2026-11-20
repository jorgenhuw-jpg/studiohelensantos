-- ============================================================================
-- STUDIO HELEN SANTOS — 09. DESCONTO POR FIDELIDADE E TERMOS DE USO
-- Programador Jorge Rodrigues - 20/11/2026.
-- Executar depois de 01..08.
--
-- Regras:
--   • 1 procedimento = 1 ponto
--   • 1 ponto = R$ 1,00
--   • troca de 1 a 20 pontos por vez (máximo R$ 20,00)
--   • pontos não expiram
--   • nível pelo total histórico de pontos (não regredir após troca)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Configuração adicional
-- ----------------------------------------------------------------------------
alter table public.salon_settings
  add column if not exists loyalty_points_per_real numeric(10, 2) not null default 1,
  add column if not exists loyalty_redeem_max_points integer not null default 20;

-- ----------------------------------------------------------------------------
-- 2. Cartão fidelidade: total histórico de pontos (base do nível)
-- ----------------------------------------------------------------------------
alter table public.loyalty_cards
  add column if not exists total_points_earned integer not null default 0;

-- Migração: quem já tem pontos passa a ter esse valor como histórico mínimo.
update public.loyalty_cards
   set total_points_earned = coalesce(points, 0)
 where coalesce(total_points_earned, 0) = 0;

-- ----------------------------------------------------------------------------
-- 3. Aceite das regras pela cliente (persistente)
-- ----------------------------------------------------------------------------
alter table public.users
  add column if not exists loyalty_terms_accepted_at timestamptz,
  add column if not exists loyalty_terms_version text;

create or replace function public.accept_loyalty_terms(p_version text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sua sessão expirou. Entre novamente.';
  end if;

  if p_version is null or length(trim(p_version)) = 0 then
    raise exception 'Versão das regras inválida.';
  end if;

  update public.users
     set loyalty_terms_accepted_at = now(),
         loyalty_terms_version = p_version
   where id = auth.uid();
end;
$$;

revoke all on function public.accept_loyalty_terms(text) from public;
grant execute on function public.accept_loyalty_terms(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Desconto nos agendamentos
-- ----------------------------------------------------------------------------
alter table public.appointments
  add column if not exists discount_amount numeric(10, 2) not null default 0;

alter table public.appointments drop constraint if exists appointments_discount_nonnegative;
alter table public.appointments add constraint appointments_discount_nonnegative
  check (discount_amount >= 0);

alter table public.appointments drop constraint if exists appointments_discount_max;
alter table public.appointments add constraint appointments_discount_max
  check (discount_amount <= 20);

alter table public.appointments drop constraint if exists appointments_total_consistent;
alter table public.appointments add constraint appointments_total_consistent
  check (total_price = services_subtotal + fine_included - discount_amount);

-- ----------------------------------------------------------------------------
-- 5. Aplicação da regra de negócio (config + serviços)
-- ----------------------------------------------------------------------------
update public.salon_settings
   set loyalty_points_per_visit = 0,          -- pontos vêm dos procedimentos
       loyalty_reward_threshold = 20,        -- meta de troca exibida no app
       loyalty_points_per_real = 1,           -- 1 ponto = R$ 1,00
       loyalty_redeem_max_points = 20;        -- máximo por troca

update public.services
   set loyalty_points = 1
 where coalesce(loyalty_points, 0) <> 1;

-- ----------------------------------------------------------------------------
-- 6. Preparação do agendamento da cliente (substitui a de 02_rls.sql)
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
  v_requested_discount numeric(10, 2);
  v_max_points integer;
  v_points_per_real numeric(10, 2);
  v_points_available integer;
  v_max_discount numeric(10, 2);
  v_discount numeric(10, 2);
  v_points_used integer;
  v_terms_at timestamptz;
  v_terms_version text;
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
  new.end_time := new.start_time + make_interval(mins => coalesce(v_duration, 0)::integer);

  v_requested_discount := coalesce(new.discount_amount, 0);
  if v_requested_discount < 0 then
    raise exception 'Desconto inválido.';
  end if;

  if v_requested_discount > 0 then
    select coalesce(loyalty_redeem_max_points, 20),
           coalesce(loyalty_points_per_real, 1)
      into v_max_points, v_points_per_real
      from public.salon_settings
     limit 1;

    select loyalty_terms_accepted_at, loyalty_terms_version
      into v_terms_at, v_terms_version
      from public.users
     where id = auth.uid();

    if v_terms_at is null or coalesce(v_terms_version, '') <> '1.0' then
      raise exception 'Leia e concorde com as regras de fidelidade antes de usar seus pontos.';
    end if;

    select coalesce(points, 0)
      into v_points_available
      from public.loyalty_cards
     where client_id = auth.uid()
       for update;
    v_points_available := coalesce(v_points_available, 0);

    if v_points_available < 1 then
      raise exception 'Você ainda não tem pontos para trocar. Faça um procedimento para ganhar seu primeiro ponto.';
    end if;

    v_max_discount := v_max_points * v_points_per_real;

    if v_requested_discount > v_max_discount then
      raise exception 'Você pode usar no máximo % pontos por vez (R$ %).', v_max_points, v_max_discount;
    end if;

    if v_requested_discount > v_points_available * v_points_per_real then
      raise exception 'Você não tem pontos suficientes para esse desconto.';
    end if;

    -- Nunca deixa o total negativo nem desconto maior que os serviços.
    v_discount := least(v_requested_discount, coalesce(v_subtotal, 0));
    v_points_used := round(v_discount / v_points_per_real)::integer;

    if v_points_used > 0 then
      update public.loyalty_cards
         set points = points - v_points_used
       where client_id = auth.uid();
    end if;

    new.discount_amount := v_discount;
  else
    new.discount_amount := 0;
  end if;

  new.total_price := coalesce(v_subtotal, 0)
                   + coalesce(v_fine, 0)
                   - coalesce(new.discount_amount, 0);

  return new;
end;
$$;

drop trigger if exists appointments_prepare_client on public.appointments;
create trigger appointments_prepare_client
  before insert on public.appointments
  for each row execute function public.prepare_client_appointment();

-- ----------------------------------------------------------------------------
-- 7. Cliente não pode alterar o desconto ao remarcar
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
     or new.discount_amount is distinct from old.discount_amount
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

-- ----------------------------------------------------------------------------
-- 8. Cancelamento devolve os pontos usados (falta não devolve)
-- ----------------------------------------------------------------------------
create or replace function public.refund_loyalty_points_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_points_per_real numeric(10, 2);
  v_points integer;
begin
  if coalesce(old.discount_amount, 0) > 0
     and old.status in ('scheduled', 'confirmed')
     and new.status = 'canceled' then

    select coalesce(loyalty_points_per_real, 1)
      into v_points_per_real
      from public.salon_settings
     limit 1;

    v_points := round(old.discount_amount / v_points_per_real)::integer;

    if v_points > 0 then
      update public.loyalty_cards
         set points = points + v_points
       where client_id = old.client_id;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_refund_loyalty_points on public.appointments;
create trigger appointments_refund_loyalty_points
  after update of status on public.appointments
  for each row execute function public.refund_loyalty_points_on_cancel();

-- ----------------------------------------------------------------------------
-- 9. Crédito de pontos por atendimento concluído (atualiza total histórico)
-- ----------------------------------------------------------------------------
create or replace function public.apply_appointment_outcome()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fine_enabled boolean;
  v_fine_amount numeric(10, 2);
  v_loyalty_enabled boolean;
  v_points_per_visit integer;
  v_points_to_credit integer;
  v_service_points integer;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if old.status not in ('scheduled', 'confirmed') then
    return new;
  end if;

  if new.status = 'no_show' then
    select coalesce(no_show_fine_enabled, false), coalesce(no_show_fine_amount, 0)
      into v_fine_enabled, v_fine_amount
      from public.salon_settings
     limit 1;

    if v_fine_enabled and v_fine_amount > 0 then
      update public.users
         set pending_fine_amount = pending_fine_amount + v_fine_amount
       where id = new.client_id;
    end if;

  elsif new.status = 'completed' then
    select coalesce(loyalty_enabled, true),
           coalesce(loyalty_points_per_visit, 0)
      into v_loyalty_enabled, v_points_per_visit
      from public.salon_settings
     limit 1;

    if v_loyalty_enabled then
      if v_points_per_visit > 0 then
        v_points_to_credit := v_points_per_visit;
      else
        select coalesce(sum(s.loyalty_points), 0)::integer
          into v_service_points
          from public.services s
         where s.id = any(new.service_ids);

        v_points_to_credit := coalesce(v_service_points, 0);
      end if;

      insert into public.loyalty_cards (client_id, points, total_completed, total_points_earned)
      values (new.client_id, coalesce(v_points_to_credit, 0), 1, coalesce(v_points_to_credit, 0))
      on conflict (client_id) do update
        set points = loyalty_cards.points + coalesce(v_points_to_credit, 0),
            total_completed = loyalty_cards.total_completed + 1,
            total_points_earned = loyalty_cards.total_points_earned + coalesce(v_points_to_credit, 0);
    else
      insert into public.loyalty_cards (client_id, points, total_completed, total_points_earned)
      values (new.client_id, 0, 1, 0)
      on conflict (client_id) do update
        set total_completed = loyalty_cards.total_completed + 1;
    end if;

    if coalesce(new.fine_included, 0) > 0 then
      update public.users
         set pending_fine_amount = greatest(0, pending_fine_amount - new.fine_included)
       where id = new.client_id;
    end if;
  end if;

  return new;
end;
$$;
