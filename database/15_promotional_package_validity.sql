-- ============================================================================
-- STUDIO HELEN SANTOS — 15. VIGÊNCIA DE PACOTES PROMOCIONAIS
-- Programador Jorge Rodrigues - 22/11/2026.
-- Executar depois de 14_reset_operational_data.sql (ou depois de 13 em bancos
-- onde o reset não foi aplicado).
--
-- Regras aprovadas:
--   • Pacote promocional passa a ter data de início e data final.
--   • Disponível somente quando is_active E início <= hoje <= fim.
--   • Ao passar da data final, o pacote é desativado automaticamente pelo banco.
--   • O cron NÃO reativa pacotes. Para reutilizar, a administradora edita as
--     datas e ativa manualmente o mesmo serviço.
--   • Cliente vê "Válido até DD/MM/AAAA" no card do pacote vigente.
--
-- Este script é idempotente: pode ser reexecutado sem duplicar estruturas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Colunas de vigência
-- ----------------------------------------------------------------------------
alter table public.services
  add column if not exists promo_start_date date,
  add column if not exists promo_end_date date;

comment on column public.services.promo_start_date is
  'Primeiro dia de disponibilidade do pacote promocional (fuso America/Sao_Paulo).';

comment on column public.services.promo_end_date is
  'Último dia de disponibilidade do pacote promocional (fuso America/Sao_Paulo).';

-- ----------------------------------------------------------------------------
-- 2. Backfill seguro de pacotes legados sem datas
--    Serve para bancos que já tinham pacotes antes deste script. Após o reset
--    operacional não há pacotes cadastrados, então este bloco não altera nada.
-- ----------------------------------------------------------------------------
update public.services
   set promo_start_date = null,
       promo_end_date = null
 where not coalesce(is_promotional_package, false)
   and (promo_start_date is not null or promo_end_date is not null);

update public.services
   set promo_start_date = case
         when promo_start_date is not null then promo_start_date
         when promo_end_date is not null then least(
           promo_end_date,
           (created_at at time zone 'America/Sao_Paulo')::date
         )
         else (created_at at time zone 'America/Sao_Paulo')::date
       end,
       promo_end_date = case
         when promo_end_date is not null then promo_end_date
         else (
           coalesce(promo_start_date, (created_at at time zone 'America/Sao_Paulo')::date)
           + interval '30 days'
         )::date
       end
 where coalesce(is_promotional_package, false)
   and (promo_start_date is null or promo_end_date is null);

-- ----------------------------------------------------------------------------
-- 3. Constraint estrutural das datas
-- ----------------------------------------------------------------------------
alter table public.services
  drop constraint if exists services_promo_dates_valid;

alter table public.services
  add constraint services_promo_dates_valid
  check (
    (
      not coalesce(is_promotional_package, false)
      and promo_start_date is null
      and promo_end_date is null
    )
    or
    (
      coalesce(is_promotional_package, false)
      and promo_start_date is not null
      and promo_end_date is not null
      and promo_end_date >= promo_start_date
    )
  );

-- ----------------------------------------------------------------------------
-- 4. Validação na escrita (formulário/admin/SQL)
-- ----------------------------------------------------------------------------
create or replace function public.validate_promotional_package_validity()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not coalesce(new.is_promotional_package, false) then
    new.promo_start_date := null;
    new.promo_end_date := null;
    return new;
  end if;

  if new.promo_start_date is null or new.promo_end_date is null then
    raise exception 'Informe a data de início e a data final do pacote promocional.';
  end if;

  if new.promo_end_date < new.promo_start_date then
    raise exception 'A data final do pacote não pode ser anterior à data de início.';
  end if;

  if coalesce(new.is_active, false) and new.promo_end_date < v_today then
    raise exception 'Não é possível manter ativo um pacote promocional com a data final vencida.';
  end if;

  return new;
end;
$$;

drop trigger if exists services_validate_promo_validity on public.services;
create trigger services_validate_promo_validity
  before insert or update on public.services
  for each row execute function public.validate_promotional_package_validity();

-- ----------------------------------------------------------------------------
-- 5. Desativação automática ao expirar
-- ----------------------------------------------------------------------------
create or replace function public.deactivate_expired_promotional_packages()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.services
     set is_active = false
   where coalesce(is_promotional_package, false)
     and is_active
     and promo_end_date is not null
     and promo_end_date < (now() at time zone 'America/Sao_Paulo')::date;
end;
$$;

-- Aplica imediatamente, sem esperar o próximo cron.
select public.deactivate_expired_promotional_packages();

-- ----------------------------------------------------------------------------
-- 6. Agendamento diário (00:05 no fuso de São Paulo = 03:05 UTC)
-- ----------------------------------------------------------------------------
create extension if not exists pg_cron with schema extensions;

select cron.unschedule('deactivate-expired-promotional-packages')
 where exists (
   select 1 from cron.job where jobname = 'deactivate-expired-promotional-packages'
 );

select cron.schedule(
  'deactivate-expired-promotional-packages',
  '5 3 * * *',
  $$
  select public.deactivate_expired_promotional_packages();
  $$
);

-- Não expõe a rotina de desativação como RPC para clientes autenticados.
revoke all on function public.deactivate_expired_promotional_packages() from public;
grant execute on function public.deactivate_expired_promotional_packages() to postgres;

-- ----------------------------------------------------------------------------
-- Conferência: colunas, constraint, trigger e cron
-- ----------------------------------------------------------------------------
select column_name, data_type, is_nullable
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'services'
   and column_name in ('promo_start_date', 'promo_end_date')
 order by column_name;

select conname, pg_get_constraintdef(oid)
  from pg_constraint
 where conrelid = 'public.services'::regclass
   and conname = 'services_promo_dates_valid';

select jobname, schedule
  from cron.job
 where jobname = 'deactivate-expired-promotional-packages';
