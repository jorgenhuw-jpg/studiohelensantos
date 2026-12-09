-- ============================================================================
-- STUDIO HELEN SANTOS — 23. NOTIFICAÇÃO PROMOCIONAL (WEB PUSH)
-- Programador Jorge Rodrigues - 09/12/2026.
-- Executar depois de 22_push_subscription_transfer.sql.
--
-- Histórico de campanhas promocionais enviadas pela administração (admin /
-- admin_manager) para clientes que ativaram o Web Push no aparelho.
--
-- • O envio real é feito pela Edge Function `send-promo-push` (service role).
-- • Esta tabela guarda apenas o registro/auditoria e os contadores.
-- • A escrita não é feita pelo app; só leitura para a administração.
-- • Nenhuma credencial fica neste script.
--
-- Script idempotente: pode ser reexecutado sem duplicar estruturas.
-- ============================================================================

create table if not exists public.promo_campaigns (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.users (id) on delete restrict,
  title text not null,
  body text not null,
  url text not null default '/client/booking',
  recipients integer not null default 0 check (recipients >= 0),
  sent integer not null default 0 check (sent >= 0),
  failed integer not null default 0 check (failed >= 0),
  removed integer not null default 0 check (removed >= 0),
  status text not null default 'sending'
    check (status in ('sending', 'sent', 'partial', 'failed')),
  last_error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint promo_campaigns_title_len check (char_length(btrim(title)) between 1 and 60),
  constraint promo_campaigns_body_len check (char_length(btrim(body)) between 1 and 180),
  constraint promo_campaigns_url_len check (char_length(url) between 1 and 200)
);

comment on table public.promo_campaigns is
  'Histórico de notificações promocionais enviadas pela administração para clientes (Web Push).';

create index if not exists promo_campaigns_created_at_idx
  on public.promo_campaigns (created_at desc);

create index if not exists promo_campaigns_created_by_idx
  on public.promo_campaigns (created_by, created_at desc);

alter table public.promo_campaigns enable row level security;

drop policy if exists "promo_campaigns_select_admin" on public.promo_campaigns;
create policy "promo_campaigns_select_admin"
  on public.promo_campaigns for select to authenticated
  using (public.is_admin());

-- Escrita apenas pela Edge Function (service role). Sem policy de INSERT/UPDATE/DELETE.
revoke all on table public.promo_campaigns from anon, authenticated;
grant select on table public.promo_campaigns to authenticated;
grant all on table public.promo_campaigns to service_role;

-- Quantidade de clientes com pelo menos uma inscrição de push ativa.
create or replace function public.count_promo_recipients()
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas a administração pode consultar.';
  end if;

  return (
    select count(distinct s.user_id)::integer
    from public.push_subscriptions s
    join public.users u on u.id = s.user_id
    where u.role = 'client'
  );
end;
$$;

comment on function public.count_promo_recipients() is
  'Retorna quantos clientes têm inscrição de Web Push ativa (somente para administração).';

revoke all on function public.count_promo_recipients() from public;
grant execute on function public.count_promo_recipients() to authenticated;
