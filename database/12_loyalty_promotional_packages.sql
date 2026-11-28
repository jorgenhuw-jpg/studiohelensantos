-- ============================================================================
-- STUDIO HELEN SANTOS — 12. PACOTES PROMOCIONAIS E FIDELIDADE
-- Programador Jorge Rodrigues - 22/11/2026.
-- Executar depois de 11_fix_refresh_loyalty_next_min.sql.
--
-- Regras aprovadas:
--   • Pacote promocional não aceita desconto por pontos.
--   • Pacote promocional não gera pontos de fidelidade.
--   • Em agendamento misto, o desconto incide apenas sobre a parte elegível
--     (serviços normais) e os pontos creditados vêm apenas desses serviços.
--
-- Este script é idempotente: pode ser reexecutado sem duplicar estruturas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Marcação no cadastro de serviços
-- ----------------------------------------------------------------------------
alter table public.services
  add column if not exists is_promotional_package boolean not null default false;

comment on column public.services.is_promotional_package is
  'Pacote promocional: não aceita desconto por pontos e não gera pontos de fidelidade.';

-- ----------------------------------------------------------------------------
-- 2. Preparação do agendamento da cliente
--    O desconto passa a ser limitado ao subtotal dos serviços elegíveis.
-- ----------------------------------------------------------------------------
create or replace function public.prepare_client_appointment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subtotal numeric(10, 2);
  v_eligible_subtotal numeric(10, 2);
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

  -- Parte do carrinho que pode receber desconto: exclui pacotes promocionais
  -- e serviços sem valor próprio.
  select coalesce(sum(price), 0)
    into v_eligible_subtotal
    from public.services
   where id = any(new.service_ids)
     and is_active
     and not coalesce(is_promotional_package, false)
     and price > 0;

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
    if coalesce(v_eligible_subtotal, 0) <= 0 then
      raise exception 'Este agendamento não possui serviços elegíveis para desconto por pontos.';
    end if;

    select coalesce(loyalty_redeem_max_points, 20),
           coalesce(loyalty_points_per_real, 1)
      into v_max_points, v_points_per_real
      from public.salon_settings
     limit 1;

    select loyalty_terms_accepted_at, loyalty_terms_version
      into v_terms_at, v_terms_version
      from public.users
     where id = auth.uid();

    if v_terms_at is null or coalesce(v_terms_version, '') < '1.1' then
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

    -- Nunca deixa o total negativo nem desconto maior que os serviços elegíveis.
    v_discount := least(v_requested_discount, coalesce(v_eligible_subtotal, 0));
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
-- 3. Pontos creditados apenas pelos serviços elegíveis
--    Em agendamento misto, o crédito considera somente os serviços normais,
--    usando o maior valor entre a configuração por visita e os pontos desses
--    serviços, para não favorecer nem penalizar o pacote promocional.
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
  v_eligible_service_points integer;
  v_eligible_service_count integer;
  v_promotional_service_count integer;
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
      select coalesce(sum(loyalty_points), 0)::integer, count(*)::integer
        into v_eligible_service_points, v_eligible_service_count
        from public.services
       where id = any(new.service_ids)
         and not coalesce(is_promotional_package, false);

      select count(*)::integer
        into v_promotional_service_count
        from public.services
       where id = any(new.service_ids)
         and coalesce(is_promotional_package, false);

      if coalesce(v_eligible_service_count, 0) = 0 then
        -- Somente pacotes promocionais: nenhum ponto é creditado.
        v_points_to_credit := 0;
      elsif coalesce(v_promotional_service_count, 0) > 0 then
        -- Agendamento misto: credita apenas pelos serviços elegíveis. Usa o
        -- maior valor entre a configuração por visita e a soma dos pontos dos
        -- serviços elegíveis, para não perder o crédito quando a administradora
        -- usa somente a configuração global.
        v_points_to_credit := greatest(
          coalesce(v_points_per_visit, 0),
          coalesce(v_eligible_service_points, 0)
        );
      elsif v_points_per_visit > 0 then
        v_points_to_credit := v_points_per_visit;
      else
        v_points_to_credit := coalesce(v_eligible_service_points, 0);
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

-- ----------------------------------------------------------------------------
-- 4. Guarda final para qualquer caminho (cliente, admin ou API direta)
--    O nome começa com "zz_" para rodar depois de appointments_prepare_client.
-- ----------------------------------------------------------------------------
create or replace function public.guard_promotional_loyalty_discount()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_eligible_subtotal numeric(10, 2);
begin
  if coalesce(new.discount_amount, 0) <= 0 then
    return new;
  end if;

  select coalesce(sum(price), 0)
    into v_eligible_subtotal
    from public.services
   where id = any(new.service_ids)
     and not coalesce(is_promotional_package, false)
     and price > 0;

  if coalesce(v_eligible_subtotal, 0) <= 0 then
    raise exception 'Pacotes promocionais não permitem desconto por pontos de fidelidade.';
  end if;

  if new.discount_amount > v_eligible_subtotal then
    raise exception 'O desconto por pontos não pode ultrapassar R$ % dos serviços elegíveis.', v_eligible_subtotal;
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_zz_guard_promotional_loyalty_discount on public.appointments;
create trigger appointments_zz_guard_promotional_loyalty_discount
  before insert or update of service_ids, discount_amount on public.appointments
  for each row execute function public.guard_promotional_loyalty_discount();
