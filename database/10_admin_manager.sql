-- ============================================================================
-- STUDIO HELEN SANTOS — 10. ADMIN MANAGER, RANKING EDITÁVEL E TESTES
-- Programador Jorge Rodrigues - 22/11/2026.
-- Executar depois de 01..09.
-- 
-- Hierarquia: admin_manager > admin > client
--
-- • is_admin()  → admin e admin_manager (herda todo o acesso existente)
-- • is_manager()→ somente admin_manager (poderes exclusivos)
-- • Níveis do ranking passam a ser configuráveis no banco
-- • Ferramenta de teste ajusta pontos de fidelidade
-- • Log de auditoria registra as ações privilegiadas
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Novo papel (comparações em ::text evitam erro de enum dentro da transação)
-- ----------------------------------------------------------------------------
alter type public.user_role add value if not exists 'admin_manager';

-- ----------------------------------------------------------------------------
-- 2. Helpers de acesso
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role::text in ('admin', 'admin_manager')
  );
$$;

create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role::text = 'admin_manager'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.is_manager() from public;
grant execute on function public.is_manager() to authenticated;

-- ----------------------------------------------------------------------------
-- 3. Guarda de papel: ninguém altera o PRÓPRIO papel; só manager altera outros
-- ----------------------------------------------------------------------------
create or replace function public.guard_user_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new; -- SQL Editor / service_role mantêm controle total
  end if;

  if new.role is distinct from old.role then
    if new.id = auth.uid() then
      raise exception 'Você não pode alterar o seu próprio perfil de acesso.';
    end if;

    if not public.is_manager() then
      raise exception 'Somente o Admin Manager pode alterar o perfil de acesso.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists users_guard_role_change on public.users;
create trigger users_guard_role_change
  before update of role on public.users
  for each row execute function public.guard_user_role_change();

-- ----------------------------------------------------------------------------
-- 4. Níveis do ranking configuráveis
-- ----------------------------------------------------------------------------
create table if not exists public.loyalty_levels (
  min_points integer primary key,
  max_points integer,
  name text not null,
  color text not null,
  soft_color text not null,
  next_min integer,
  constraint loyalty_levels_min_positive check (min_points >= 1),
  constraint loyalty_levels_range_valid check (max_points is null or max_points >= min_points),
  constraint loyalty_levels_next_valid check (next_min is null or next_min > min_points)
);

alter table public.loyalty_levels enable row level security;

drop policy if exists "loyalty_levels_select_authenticated" on public.loyalty_levels;
create policy "loyalty_levels_select_authenticated"
  on public.loyalty_levels for select to authenticated
  using (true);

drop policy if exists "loyalty_levels_write_manager" on public.loyalty_levels;
create policy "loyalty_levels_write_manager"
  on public.loyalty_levels for all to authenticated
  using (public.is_manager())
  with check (public.is_manager());

-- Valores atuais (idempotente)
insert into public.loyalty_levels (min_points, max_points, name, color, soft_color, next_min)
values
  (1, 20, 'Bronze', '#A97142', '#F4E7DC', 21),
  (21, 50, 'Prata', '#7A869A', '#ECEFF3', 51),
  (51, 100, 'Ouro', '#C9A227', '#F7EDCB', 101),
  (101, 200, 'Diamante', '#4A90C2', '#E4F0F8', 201),
  (201, null, 'Lilás Premium', '#8E6BB1', '#EADEF6', null)
on conflict (min_points) do nothing;

-- ----------------------------------------------------------------------------
-- 5. Log de auditoria
-- ----------------------------------------------------------------------------
create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.users (id) on delete set null,
  actor_email text,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx
  on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;

drop policy if exists "admin_audit_log_select_admin" on public.admin_audit_log;
create policy "admin_audit_log_select_admin"
  on public.admin_audit_log for select to authenticated
  using (public.is_admin());

create or replace function public.record_admin_action(
  p_action text,
  p_target_type text default null,
  p_target_id text default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Ação não autorizada.';
  end if;

  select email into v_email from public.users where id = auth.uid();

  insert into public.admin_audit_log (actor_id, actor_email, action, target_type, target_id, details)
  values (auth.uid(), v_email, p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

revoke all on function public.record_admin_action(text, text, text, jsonb) from public;
grant execute on function public.record_admin_action(text, text, text, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. RPCs exclusivas do Admin Manager
-- ----------------------------------------------------------------------------

-- Mantém next_min coerente com as faixas após qualquer alteração.
create or replace function public.refresh_loyalty_next_min()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_manager() then
    raise exception 'Ação não autorizada.';
  end if;

  -- O filtro explícito é necessário porque o papel authenticator do Supabase
  -- carrega o pg-safeupdate, que recusa UPDATE/DELETE sem WHERE (mesmo em SECURITY DEFINER).
  update public.loyalty_levels l
     set next_min = (
       select min(l2.min_points)
       from public.loyalty_levels l2
       where l2.min_points > l.min_points
     )
   where true;
end;
$$;

revoke all on function public.refresh_loyalty_next_min() from public;
grant execute on function public.refresh_loyalty_next_min() to authenticated;

create or replace function public.set_user_role(p_user_id uuid, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.user_role;
begin
  if not public.is_manager() then
    raise exception 'Somente o Admin Manager pode alterar perfis de acesso.';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'Você não pode alterar o seu próprio perfil de acesso.';
  end if;

  select role into v_old from public.users where id = p_user_id;
  if not found then
    raise exception 'Usuário não encontrado.';
  end if;

  update public.users set role = p_role where id = p_user_id;

  perform public.record_admin_action(
    'alterar_perfil',
    'users',
    p_user_id::text,
    jsonb_build_object('de', v_old::text, 'para', p_role::text)
  );
end;
$$;

revoke all on function public.set_user_role(uuid, public.user_role) from public;
grant execute on function public.set_user_role(uuid, public.user_role) to authenticated;

create or replace function public.set_test_loyalty_points(
  p_client_id uuid,
  p_points integer,
  p_total_earned integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_old_points integer;
  v_old_total integer;
begin
  if not public.is_manager() then
    raise exception 'Somente o Admin Manager pode usar as ferramentas de teste.';
  end if;

  if p_points is null or p_total_earned is null or p_points < 0 or p_total_earned < 0 then
    raise exception 'Informe valores válidos (maiores ou iguais a zero).';
  end if;

  if p_points > 1000000 or p_total_earned > 1000000 then
    raise exception 'Limite de 1.000.000 pontos por teste.';
  end if;

  select role::text into v_role from public.users where id = p_client_id;
  if v_role is distinct from 'client' then
    raise exception 'Escolha um perfil de cliente.';
  end if;

  select coalesce(points, 0), coalesce(total_points_earned, 0)
    into v_old_points, v_old_total
    from public.loyalty_cards
   where client_id = p_client_id;

  insert into public.loyalty_cards (client_id, points, total_points_earned, total_completed)
  values (p_client_id, p_points, p_total_earned, 0)
  on conflict (client_id) do update
    set points = excluded.points,
        total_points_earned = excluded.total_points_earned;

  perform public.record_admin_action(
    'teste_definir_pontos',
    'loyalty_cards',
    p_client_id::text,
    jsonb_build_object(
      'pontos_de', v_old_points, 'pontos_para', p_points,
      'historico_de', v_old_total, 'historico_para', p_total_earned
    )
  );
end;
$$;

revoke all on function public.set_test_loyalty_points(uuid, integer, integer) from public;
grant execute on function public.set_test_loyalty_points(uuid, integer, integer) to authenticated;

create or replace function public.save_loyalty_level(
  p_min_points integer,
  p_max_points integer,
  p_name text,
  p_color text,
  p_soft_color text,
  p_next_min integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_manager() then
    raise exception 'Somente o Admin Manager pode configurar os níveis.';
  end if;

  if p_min_points is null or p_min_points < 1 or p_name is null or length(trim(p_name)) = 0 then
    raise exception 'Informe a faixa inicial e o nome do nível.';
  end if;

  if p_max_points is not null and p_max_points < p_min_points then
    raise exception 'A faixa final não pode ser menor que a inicial.';
  end if;

  if p_color is null or p_color !~ '^#[0-9A-Fa-f]{6}$'
     or p_soft_color is null or p_soft_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'Use cores no formato #RRGGBB.';
  end if;

  insert into public.loyalty_levels (min_points, max_points, name, color, soft_color, next_min)
  values (p_min_points, p_max_points, trim(p_name), p_color, p_soft_color, p_next_min)
  on conflict (min_points) do update
    set max_points = excluded.max_points,
        name = excluded.name,
        color = excluded.color,
        soft_color = excluded.soft_color,
        next_min = excluded.next_min;

  perform public.refresh_loyalty_next_min();

  perform public.record_admin_action(
    'salvar_nivel',
    'loyalty_levels',
    p_min_points::text,
    jsonb_build_object('nome', trim(p_name), 'faixa', p_min_points || ' - ' || coalesce(p_max_points::text, 'infinito'))
  );
end;
$$;

revoke all on function public.save_loyalty_level(integer, integer, text, text, text, integer) from public;
grant execute on function public.save_loyalty_level(integer, integer, text, text, text, integer) to authenticated;

create or replace function public.delete_loyalty_level(p_min_points integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not public.is_manager() then
    raise exception 'Somente o Admin Manager pode configurar os níveis.';
  end if;

  select count(*) into v_count from public.loyalty_levels;
  if v_count <= 1 then
    raise exception 'Não é possível remover o último nível.';
  end if;

  delete from public.loyalty_levels where min_points = p_min_points;
  perform public.refresh_loyalty_next_min();

  perform public.record_admin_action('remover_nivel', 'loyalty_levels', p_min_points::text);
end;
$$;

revoke all on function public.delete_loyalty_level(integer) from public;
grant execute on function public.delete_loyalty_level(integer) to authenticated;
