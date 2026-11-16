-- ============================================================================
-- STUDIO HELEN SANTOS — 06. NOTIFICAÇÕES PUSH (WEB PUSH)
-- Programador Jorge Rodrigues - 16/11/2026.
-- Executar depois de 01..05.
-- ----------------------------------------------------------------------------
-- Armazena as inscrições (subscriptions) de push por usuário. A entrega real
-- dos lembretes (24h/2h antes) é feita por uma Edge Function agendada
-- (Etapa 7), que usa a chave privada VAPID (nunca exposta no app).
-- ============================================================================

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_unique unique (endpoint)
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own_or_admin" on public.push_subscriptions;
create policy "push_subscriptions_select_own_or_admin"
  on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
  on public.push_subscriptions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_delete_own_or_admin" on public.push_subscriptions;
create policy "push_subscriptions_delete_own_or_admin"
  on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- trigger updated_at (reaproveita a função já criada na Etapa 1)
drop trigger if exists push_subscriptions_set_updated_at on public.push_subscriptions;
create trigger push_subscriptions_set_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();
