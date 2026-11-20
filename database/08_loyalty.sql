-- ============================================================================
-- STUDIO HELEN SANTOS — 08. FIDELIDADE CONFIGURÁVEL E RESGATES
-- Programador Jorge Rodrigues - 20/11/2026.
-- Executar depois de 01..07.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Configuração da fidelidade no salão
-- ----------------------------------------------------------------------------
alter table public.salon_settings
  add column if not exists loyalty_enabled boolean not null default true,
  add column if not exists loyalty_points_per_visit integer not null default 1,
  add column if not exists loyalty_reward_threshold integer not null default 5;

-- ----------------------------------------------------------------------------
-- 2. Pontos por serviço
-- ----------------------------------------------------------------------------
alter table public.services
  add column if not exists loyalty_points integer not null default 1;

-- ----------------------------------------------------------------------------
-- 3. Resgates de fidelidade
-- ----------------------------------------------------------------------------
create table if not exists public.loyalty_redemptions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.users (id) on delete cascade,
  points_spent integer not null check (points_spent > 0),
  reward_description text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.users (id)
);

create index if not exists loyalty_redemptions_client_idx
  on public.loyalty_redemptions (client_id);
create index if not exists loyalty_redemptions_status_idx
  on public.loyalty_redemptions (status);

alter table public.loyalty_redemptions enable row level security;

drop policy if exists "loyalty_redemptions_select_own_or_admin" on public.loyalty_redemptions;
create policy "loyalty_redemptions_select_own_or_admin"
  on public.loyalty_redemptions for select to authenticated
  using (client_id = auth.uid() or public.is_admin());

drop policy if exists "loyalty_redemptions_insert_own" on public.loyalty_redemptions;
create policy "loyalty_redemptions_insert_own"
  on public.loyalty_redemptions for insert to authenticated
  with check (client_id = auth.uid());

drop policy if exists "loyalty_redemptions_update_admin" on public.loyalty_redemptions;
create policy "loyalty_redemptions_update_admin"
  on public.loyalty_redemptions for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "loyalty_redemptions_delete_admin" on public.loyalty_redemptions;
create policy "loyalty_redemptions_delete_admin"
  on public.loyalty_redemptions for delete to authenticated
  using (public.is_admin());

drop trigger if exists loyalty_redemptions_set_updated_at on public.loyalty_redemptions;
create trigger loyalty_redemptions_set_updated_at
  before update on public.loyalty_redemptions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Gatilho de desfecho: créditos de fidelidade configuráveis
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
           coalesce(loyalty_points_per_visit, 1)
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

      if v_points_to_credit > 0 then
        insert into public.loyalty_cards (client_id, points, total_completed)
        values (new.client_id, v_points_to_credit, 1)
        on conflict (client_id) do update
          set points = loyalty_cards.points + v_points_to_credit,
              total_completed = loyalty_cards.total_completed + 1;
      else
        -- ainda conta o atendimento, sem pontos
        insert into public.loyalty_cards (client_id, points, total_completed)
        values (new.client_id, 0, 1)
        on conflict (client_id) do update
          set total_completed = loyalty_cards.total_completed + 1;
      end if;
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
