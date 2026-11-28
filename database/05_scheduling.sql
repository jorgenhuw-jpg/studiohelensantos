-- ============================================================================
-- STUDIO HELEN SANTOS — 05. MOTOR DE HORÁRIOS, MULTAS E FIDELIDADE
-- Programador Jorge Rodrigues - 16/11/2026.
-- Executar depois de 01_schema.sql, 02_rls.sql, 03_seed.sql e 04_storage.sql.
--
-- Esta etapa adiciona o que ainda não existia no banco:
--   1. RPC de agenda ocupada (a cliente não enxerga agendamentos de terceiros);
--   2. Gatilho de desfecho do agendamento (falta, conclusão e fidelidade);
--   3. Isenção manual de multa pela administradora.
--
-- O script é idempotente: pode ser reexecutado sem duplicar estruturas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Agenda ocupada de um intervalo (somente horários, sem dados de clientes)
--
-- A RLS de `appointments` permite que a cliente leia apenas os próprios
-- agendamentos. Para calcular horários livres o app precisa saber quando a
-- agenda está ocupada, então esta função `security definer` expõe apenas
-- `starts_at` / `ends_at` / `kind` — nunca quem agendou.
--
-- Os limites são passados como timestamptz prontos (o app calcula o dia no
-- fuso do salão), evitando depender do TimeZone da sessão do Postgres.
-- ----------------------------------------------------------------------------
create or replace function public.get_busy_intervals(
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  starts_at timestamptz,
  ends_at timestamptz,
  kind text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_to <= p_from then
    raise exception 'Intervalo inválido.';
  end if;

  -- Evita varreduras longas/abuso de enumeracao da agenda.
  if p_to - p_from > interval '62 days' then
    raise exception 'Intervalo máximo permitido: 62 dias.';
  end if;

  return query
    select a.start_time, a.end_time, 'appointment'::text
    from public.appointments a
    where a.status in ('scheduled', 'confirmed')
      and a.start_time < p_to
      and a.end_time > p_from

    union all

    select b.start_time, b.end_time, 'blocked'::text
    from public.blocked_slots b
    where b.start_time < p_to
      and b.end_time > p_from

    order by 1;
end;
$$;

comment on function public.get_busy_intervals(timestamptz, timestamptz) is
  'Intervalos ocupados (agendamentos ativos + bloqueios) sem expor dados das clientes. Usado no cálculo de horários livres.';

revoke all on function public.get_busy_intervals(timestamptz, timestamptz) from public;
grant execute on function public.get_busy_intervals(timestamptz, timestamptz) to authenticated;

-- ----------------------------------------------------------------------------
-- 1.1 Rate limit de criação de agendamentos por cliente
--
-- Supabase Auth já limita login/cadastro (configurável no painel). Aqui evitamos
-- que uma conta autenticada crie agendamentos em massa. Administradoras ficam
-- de fora porque podem organizar a agenda da cliente.
-- ----------------------------------------------------------------------------
create or replace function public.guard_appointment_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent integer;
begin
  if tg_op <> 'INSERT' then
    return new;
  end if;

  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  select count(*) into v_recent
  from public.appointments
  where client_id = new.client_id
    and created_at > now() - interval '1 hour';

  if v_recent >= 10 then
    raise exception 'Muitos agendamentos em pouco tempo. Tente novamente mais tarde.';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_appointment_rate_limit() from public;

drop trigger if exists appointments_rate_limit on public.appointments;
create trigger appointments_rate_limit
  before insert on public.appointments
  for each row execute function public.guard_appointment_rate_limit();

-- ----------------------------------------------------------------------------
-- 2. Desfecho do agendamento
--
-- Regras (somente a administradora consegue mudar para 'completed'/'no_show';
-- a guarda `guard_client_appointment_update` já bloqueia isso para a cliente):
--
--   • no_show   → soma a multa configurada em `users.pending_fine_amount`
--                 (se `no_show_fine_enabled` e valor > 0)
--   • completed → credita 1 ponto de fidelidade (+1 atendimento) e abate da
--                 multa pendente o valor que já estava incluído no agendamento
--                 (`fine_included`)
--   • canceled  → não altera multa: a multa só é quitada ao concluir
--
-- Só transições a partir de agendamentos em aberto contam, então reenviar o
-- mesmo status (ou corrigir um registro já finalizado) não duplica efeitos.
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
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  -- Só conta a primeira transição a partir de um agendamento em aberto.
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
    insert into public.loyalty_cards (client_id, points, total_completed)
    values (new.client_id, 1, 1)
    on conflict (client_id) do update
      set points = loyalty_cards.points + 1,
          total_completed = loyalty_cards.total_completed + 1;

    if coalesce(new.fine_included, 0) > 0 then
      update public.users
         set pending_fine_amount = greatest(0, pending_fine_amount - new.fine_included)
       where id = new.client_id;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_apply_outcome on public.appointments;
create trigger appointments_apply_outcome
  after update of status on public.appointments
  for each row execute function public.apply_appointment_outcome();

-- ----------------------------------------------------------------------------
-- 3. Isenção manual de multa (botão "Remover/Perdoar a multa" da admin)
--
-- Zera a multa pendente da cliente e tira a cobrança dos agendamentos que
-- ainda estão em aberto (recalculando o total).
-- ----------------------------------------------------------------------------
create or replace function public.waive_client_fine(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas a administradora pode perdoar multas.';
  end if;

  update public.users
     set pending_fine_amount = 0
   where id = p_client_id;

  update public.appointments
     set fine_included = 0,
         total_price = services_subtotal
   where client_id = p_client_id
     and status in ('scheduled', 'confirmed')
     and fine_included > 0;
end;
$$;

comment on function public.waive_client_fine(uuid) is
  'Isenção manual de multa: zera users.pending_fine_amount e a cobrança nos agendamentos em aberto.';

revoke all on function public.waive_client_fine(uuid) from public;
grant execute on function public.waive_client_fine(uuid) to authenticated;

-- ============================================================================
-- Verificação rápida (rodar manualmente no SQL Editor, opcional)
-- ============================================================================
-- select * from public.get_busy_intervals(now(), now() + interval '7 days');
