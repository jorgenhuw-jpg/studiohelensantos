-- ============================================================================
-- STUDIO HELEN SANTOS — 18. ENDURECIMENTO DE SEGURANÇA
-- Programador Jorge Rodrigues - 28/11/2026.
-- Executar depois de 17_date_overrides.sql.
--
-- Aplica, em um banco já existente:
--   1. Storage privado + URLs assinadas (fotos antes/depois);
--   2. Limite de intervalo da agenda e rate limit de agendamentos;
--   3. Auditoria ampliada (configurações, serviços, bloqueios, despesas, resgates);
--   4. Limites de tamanho em textos livres;
--   5. Segredo do cron no Vault (sem texto em `cron.job`).
--
-- NOTA: Para configurar o cron (seção 5), substitua <CRON_SECRET> pelo mesmo
-- valor configurado como secret CRON_SECRET da Edge Function `send-reminders`
-- (mínimo 32 caracteres) e <PROJECT_REF> pela ref do projeto. Se os
-- placeholders não forem preenchidos, as seções 1-4 serão aplicadas e a seção 5
-- (cron) será ignorada com NOTICE, sem erro.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Storage privado
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('service-images', 'service-images', false)
on conflict (id) do update set public = false;

update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'service-images';

drop policy if exists "service_images_public_read" on storage.objects;
drop policy if exists "service_images_auth_read" on storage.objects;
create policy "service_images_auth_read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'service-images'
    and (
      public.is_admin()
      or exists (
        select 1
        from public.services s
        where s.id::text = (storage.foldername(storage.objects.name))[1]
          and s.is_active
      )
    )
  );

drop policy if exists "service_images_admin_insert" on storage.objects;
create policy "service_images_admin_insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'service-images' and public.is_admin());

drop policy if exists "service_images_admin_update" on storage.objects;
create policy "service_images_admin_update"
  on storage.objects for update to authenticated
  using (bucket_id = 'service-images' and public.is_admin())
  with check (bucket_id = 'service-images' and public.is_admin());

drop policy if exists "service_images_admin_delete" on storage.objects;
create policy "service_images_admin_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'service-images' and public.is_admin());

-- Converte URLs públicas antigas em caminhos relativos; os arquivos continuam
-- no mesmo bucket, apenas deixam de ser servidos sem assinatura.
update public.services s
   set before_after_images = migrated.paths
  from (
    select src.id as service_id,
           coalesce(
             array_agg(
               case
                 when raw.value like '%/service-images/%'
                   then substring(raw.value from '/service-images/([^?]+)')
                 else raw.value
               end
               order by raw.ord
             ),
             '{}'::text[]
           ) as paths
      from public.services src
      cross join lateral unnest(src.before_after_images) with ordinality as raw(value, ord)
     group by src.id
  ) migrated
 where s.id = migrated.service_id
   and array_to_string(s.before_after_images, ',') like '%/service-images/%';

alter table public.services drop constraint if exists services_images_limit;
alter table public.services
  add constraint services_images_limit
  check (cardinality(before_after_images) <= 12);

-- ----------------------------------------------------------------------------
-- 2. Agenda: limite de intervalo e rate limit de criação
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

revoke all on function public.get_busy_intervals(timestamptz, timestamptz) from public;
grant execute on function public.get_busy_intervals(timestamptz, timestamptz) to authenticated;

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
-- 3. Auditoria ampliada
--
-- Registra quais colunas mudaram, mas NUNCA os valores — evita CPF, observações
-- e outros dados sensíveis dentro de admin_audit_log.
-- ----------------------------------------------------------------------------
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_key text;
  v_columns text[] := '{}'::text[];
  v_email text;
begin
  if auth.uid() is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_old := '{}'::jsonb;
    v_new := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_new := '{}'::jsonb;
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
  end if;

  for v_key in
    select col
    from jsonb_object_keys(v_old) as t(col)
    union
    select col
    from jsonb_object_keys(v_new) as t(col)
    order by 1
  loop
    if v_key not in ('created_at', 'updated_at')
       and v_old -> v_key is distinct from v_new -> v_key then
      v_columns := v_columns || v_key;
    end if;
  end loop;

  select email into v_email from public.users where id = auth.uid();

  insert into public.admin_audit_log
    (actor_id, actor_email, action, target_type, target_id, details)
  values
    (auth.uid(), v_email, 'row_' || lower(tg_op), tg_table_name,
     coalesce(v_new ->> 'id', v_old ->> 'id'),
     jsonb_build_object('columns', to_jsonb(v_columns)));

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.audit_row_change() from public;

drop trigger if exists audit_salon_settings on public.salon_settings;
create trigger audit_salon_settings
  after insert or update or delete on public.salon_settings
  for each row execute function public.audit_row_change();

drop trigger if exists audit_services on public.services;
create trigger audit_services
  after insert or update or delete on public.services
  for each row execute function public.audit_row_change();

drop trigger if exists audit_blocked_slots on public.blocked_slots;
create trigger audit_blocked_slots
  after insert or update or delete on public.blocked_slots
  for each row execute function public.audit_row_change();

drop trigger if exists audit_expenses on public.expenses;
create trigger audit_expenses
  after insert or update or delete on public.expenses
  for each row execute function public.audit_row_change();

drop trigger if exists audit_loyalty_redemptions on public.loyalty_redemptions;
create trigger audit_loyalty_redemptions
  after insert or update or delete on public.loyalty_redemptions
  for each row execute function public.audit_row_change();

-- ----------------------------------------------------------------------------
-- 4. Limites de tamanho em textos livres
-- ----------------------------------------------------------------------------
alter table public.anamnesis drop constraint if exists anamnesis_text_limit;
alter table public.anamnesis
  add constraint anamnesis_text_limit check (
    length(coalesce(allergies, '')) <= 2000
    and length(coalesce(skin_observations, '')) <= 5000
  );

alter table public.appointments drop constraint if exists appointments_notes_limit;
alter table public.appointments
  add constraint appointments_notes_limit check (length(coalesce(notes, '')) <= 2000);

-- ----------------------------------------------------------------------------
-- 5. Cron: segredo no Vault (reaplicação de 07_push_cron.sql)
-- ----------------------------------------------------------------------------
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema extensions;
create extension if not exists supabase_vault with schema vault;

do $do$
declare
  v_secret text := '<CRON_SECRET>';
  v_project_ref text := '<PROJECT_REF>';
  v_url text;
  v_cmd text;
begin
  if v_secret like '%<%' or v_secret like '%>%' or length(v_secret) < 32
     or v_project_ref like '%<%' or v_project_ref like '%>%' then
    raise notice 'Seção 5 (cron) ignorada: preencha <CRON_SECRET> (mín. 32 chars) e <PROJECT_REF> para configurar o cron.';
    return;
  end if;

  delete from vault.secrets where name = 'shs_cron_secret';
  perform vault.create_secret(
    v_secret,
    'shs_cron_secret',
    'Segredo do cron send-reminders'
  );

  if exists (select 1 from cron.job where jobname = 'send-push-reminders') then
    perform cron.unschedule('send-push-reminders');
  end if;

  v_url := 'https://' || v_project_ref || '.supabase.co/functions/v1/send-reminders';
  v_cmd := format(
    $cmd$
    select net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || coalesce(
          (select decrypted_secret from vault.decrypted_secrets where name = 'shs_cron_secret'),
          ''
        )
      ),
      body := '{}'::jsonb
    ) as request_id;
    $cmd$,
    v_url
  );

  perform cron.schedule('send-push-reminders', '*/15 * * * *', v_cmd);
  raise notice 'Seção 5 (cron) configurada com sucesso.';
end
$do$;

-- ============================================================================
-- Verificações manuais (SQL Editor)
-- ============================================================================
-- select id, name, public, file_size_limit from storage.buckets where id = 'service-images';
-- select action, target_type, target_id, details from public.admin_audit_log order by id desc limit 20;
-- select jobid, jobname, schedule from cron.job where jobname = 'send-push-reminders';
-- select name, created_at from vault.decrypted_secrets where name = 'shs_cron_secret';
