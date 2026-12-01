-- ============================================================================
-- STUDIO HELEN SANTOS — 21. AVISO DE NOVO AGENDAMENTO (WEB PUSH)
-- Programador Jorge Rodrigues - 01/12/2026.
-- Executar depois de 20_fix_audit_row_change.sql.
--
-- Quando um agendamento é criado (pela cliente ou pela administradora), a fila
-- `admin_notifications` recebe uma linha e a Edge Function `send-admin-push`
-- avisa todos os aparelhos inscritos de admin / admin_manager via Web Push.
--
-- • A reserva nunca falha por causa da notificação: a chamada é assíncrona
--   (pg_net) e fica dentro de um bloco de exceção; o cron de 5 minutos
--   reprocessa a fila.
-- • O segredo usado é o mesmo já existente no Vault (`shs_cron_secret`),
--   gravado por 07_push_cron.sql / 18_security_hardening.sql.
-- • Nenhuma credencial fica no texto do job.
--
-- Substitua antes de rodar:
--   <PROJECT_REF> -> ref do projeto (ex.: ixbvejwhqfwucvqtgldy)
--
-- Script idempotente: pode ser reexecutado sem duplicar estruturas.
-- ============================================================================

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema extensions;
create extension if not exists supabase_vault with schema vault;

-- ----------------------------------------------------------------------------
-- 1. Fila e idempotência (1 linha por agendamento)
-- ----------------------------------------------------------------------------
create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  processing_started_at timestamptz,
  processed_at timestamptz,
  constraint admin_notifications_appointment_unique unique (appointment_id)
);

comment on table public.admin_notifications is
  'Fila de avisos de novo agendamento para os aparelhos da administração (Web Push).';
comment on column public.admin_notifications.status is
  'pending/processing = ainda não entregue; sent = enviado a pelo menos um aparelho; failed = esgotou tentativas ou não havia inscrição.';

create index if not exists admin_notifications_pending_idx
  on public.admin_notifications (status, created_at);

alter table public.admin_notifications enable row level security;

drop policy if exists "admin_notifications_select_admin" on public.admin_notifications;
create policy "admin_notifications_select_admin"
  on public.admin_notifications for select to authenticated
  using (public.is_admin());

-- A escrita é feita apenas pela Edge Function (service role) e pelo trigger
-- (security definer). Não existe policy de INSERT/UPDATE/DELETE para o app.
revoke all on table public.admin_notifications from anon, authenticated;
grant select on table public.admin_notifications to authenticated;
grant all on table public.admin_notifications to service_role;

-- ----------------------------------------------------------------------------
-- 2. Claim atômico (evita envio duplicado entre trigger e cron)
-- ----------------------------------------------------------------------------
create or replace function public.claim_admin_notifications(
  p_limit integer default 20,
  p_appointment_id uuid default null
)
returns setof public.admin_notifications
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Recupera linhas presas em 'processing' (função interrompida no meio).
  update public.admin_notifications
     set status = 'failed',
         last_error = coalesce(last_error, 'Processamento interrompido.')
   where status = 'processing'
     and processing_started_at < now() - interval '10 minutes';

  return query
  with candidates as (
    select n.id
    from public.admin_notifications n
    where n.status in ('pending', 'failed')
      and n.attempts < 5
      and n.created_at > now() - interval '2 hours'
      and (p_appointment_id is null or n.appointment_id = p_appointment_id)
    order by n.created_at
    limit greatest(1, least(coalesce(p_limit, 20), 50))
    for update skip locked
  )
  update public.admin_notifications n
     set status = 'processing',
         attempts = n.attempts + 1,
         processing_started_at = now()
    from candidates c
   where n.id = c.id
  returning n.*;
end;
$$;

revoke all on function public.claim_admin_notifications(integer, uuid) from public;
grant execute on function public.claim_admin_notifications(integer, uuid) to service_role;

-- ----------------------------------------------------------------------------
-- 3. Enfileira + acorda a Edge Function imediatamente
-- ----------------------------------------------------------------------------
do $migration$
declare
  v_project_ref text := '<PROJECT_REF>';
  v_url text;
begin
  if v_project_ref like '%<%' or v_project_ref like '%>%' then
    raise exception 'Preencha <PROJECT_REF> antes de rodar 21_admin_push.sql.';
  end if;

  v_url := 'https://' || v_project_ref || '.supabase.co/functions/v1/send-admin-push';

  execute format($fn$
    create or replace function public.enqueue_admin_notification()
    returns trigger
    language plpgsql
    security definer
    set search_path = public
    as $body$
    declare
      v_secret text;
    begin
      insert into public.admin_notifications (appointment_id)
      values (new.id)
      on conflict (appointment_id) do nothing;

      -- Aviso imediato. Se falhar (ou a transação ainda não tiver commitado),
      -- o cron de 5 minutos reprocessa a fila.
      begin
        select decrypted_secret into v_secret
        from vault.decrypted_secrets
        where name = 'shs_cron_secret'
        limit 1;

        if coalesce(v_secret, '') <> '' then
          perform net.http_post(
            url := %L,
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'Authorization', 'Bearer ' || v_secret
            ),
            body := jsonb_build_object('mode', 'process', 'appointmentId', new.id)
          );
        end if;
      exception when others then
        -- Notificação nunca bloqueia o agendamento.
        null;
      end;

      return new;
    end;
    $body$;
  $fn$, v_url);
end
$migration$;

revoke all on function public.enqueue_admin_notification() from public;

drop trigger if exists appointments_notify_admin on public.appointments;
create trigger appointments_notify_admin
  after insert on public.appointments
  for each row execute function public.enqueue_admin_notification();

-- ----------------------------------------------------------------------------
-- 4. Cron de segurança (reprocessa a fila a cada 5 minutos)
-- ----------------------------------------------------------------------------
do $cron$
declare
  v_project_ref text := '<PROJECT_REF>';
  v_url text;
  v_cmd text;
begin
  if v_project_ref like '%<%' or v_project_ref like '%>%' then
    raise exception 'Preencha <PROJECT_REF> antes de rodar 21_admin_push.sql.';
  end if;

  v_url := 'https://' || v_project_ref || '.supabase.co/functions/v1/send-admin-push';

  if exists (select 1 from cron.job where jobname = 'send-admin-push') then
    perform cron.unschedule('send-admin-push');
  end if;

  v_cmd := format($cmd$
    select net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || coalesce(
          (select decrypted_secret from vault.decrypted_secrets where name = 'shs_cron_secret'),
          ''
        )
      ),
      body := '{"mode":"process"}'::jsonb
    ) as request_id;
  $cmd$, v_url);

  perform cron.schedule('send-admin-push', '*/5 * * * *', v_cmd);
end
$cron$;

-- ----------------------------------------------------------------------------
-- 5. Conferência (rode os selects separadamente no SQL Editor)
-- ----------------------------------------------------------------------------
-- select jobid, jobname, schedule, active from cron.job where jobname = 'send-admin-push';
-- select status, count(*) from public.admin_notifications group by status;
