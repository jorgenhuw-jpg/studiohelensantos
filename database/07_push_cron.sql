-- ============================================================================
-- STUDIO HELEN SANTOS — 07. LEMBRETES DE PUSH (CRON)
-- Programador Jorge Rodrigues - 16/11/2026.
-- Executar depois de 01..06.
--
-- Adiciona colunas de controle de lembrete em `appointments` e agenda a Edge
-- Function `send-reminders` a cada 15 minutos via pg_cron + pg_net.
--
-- O segredo NÃO fica em texto no job: é guardado no Vault e lido na execução.
-- Substitua antes de rodar:
--   <PROJECT_REF>   -> ref do projeto (ex.: ixbvejwhqfwucvqtgldy)
--   <CRON_SECRET>   -> o mesmo valor configurado como secret CRON_SECRET na
--                      Edge Function (mínimo de 32 caracteres)
-- ============================================================================
-- ----------------------------------------------------------------------------
-- 1. Colunas de controle de lembrete
-- ----------------------------------------------------------------------------
alter table public.appointments
  add column if not exists reminder_24h_sent_at timestamptz,
  add column if not exists reminder_2h_sent_at timestamptz;

-- ----------------------------------------------------------------------------
-- 2. Guarda: cliente não pode mexer nas colunas de lembrete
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
     or new.created_at is distinct from old.created_at
     or new.reminder_24h_sent_at is distinct from old.reminder_24h_sent_at
     or new.reminder_2h_sent_at is distinct from old.reminder_2h_sent_at then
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

-- ----------------------------------------------------------------------------
-- 3. Extensões, segredo no Vault e agendamento (pg_cron + pg_net)
-- ----------------------------------------------------------------------------
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema extensions;
create extension if not exists supabase_vault with schema vault;

-- Roda sempre que o script é executado: isso também rotaciona o segredo.
do $$
declare
  v_secret text := '<CRON_SECRET>';
begin
  if v_secret like '%<%' or v_secret like '%>%' or length(v_secret) < 32 then
    raise exception 'Preencha o segredo do cron com ao menos 32 caracteres antes de rodar este script.';
  end if;

  delete from vault.secrets where name = 'shs_cron_secret';
  perform vault.create_secret(
    v_secret,
    'shs_cron_secret',
    'Segredo do cron send-reminders'
  );
end $$;

-- Remove agendamento anterior (se existir) e recria lendo o segredo do Vault.
select cron.unschedule('send-push-reminders')
where exists (select 1 from cron.job where jobname = 'send-push-reminders');

select cron.schedule(
  'send-push-reminders',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || coalesce(
        (select decrypted_secret from vault.decrypted_secrets where name = 'shs_cron_secret'),
        ''
      )
    ),
    body := '{}'::jsonb
  ) as request_id;
  $$
);

-- Conferência: o job não deve conter o valor do segredo em texto.
select jobid, jobname, schedule, active
from cron.job
where jobname = 'send-push-reminders';
