-- ============================================================================
-- STUDIO HELEN SANTOS — 17. DATAS ESPECIAIS (LIBERAÇÃO POR DATA)
-- Programador Jorge Rodrigues - 28/11/2026.
-- Executar depois de 01..16.
--
-- • A grade semanal (salon_settings.working_days) continua como regra padrão.
-- • date_overrides registra exceções em datas específicas (AAAA-MM-DD):
--     modo 'open'  → libera a data (mesmo quando o dia da semana está desativado)
--     modo 'closed'→ fecha a data (mesmo quando o dia da semana está ativo)
-- • Os horários da exceção são sempre gravados na linha (preenchidos com o
--   expediente padrão no app e ajustáveis pela administradora).
-- • Escrita somente via RPC (com auditoria) ou SQL Editor / service_role.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabela
-- ----------------------------------------------------------------------------
create table if not exists public.date_overrides (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  mode text not null default 'open' check (mode in ('open', 'closed')),
  open_time text not null,
  close_time text not null,
  break_start text,
  break_end text,
  reason text check (reason is null or length(trim(reason)) <= 120),
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint date_overrides_date_key unique (date)
);

comment on table public.date_overrides is
  'Exceções de agenda por data específica: liberam ou fecham um dia, com horários próprios.';

-- Validação dos horários (idempotente, para funcionar também em bancos já migrados).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'date_overrides_hours_valid'
      and conrelid = 'public.date_overrides'::regclass
  ) then
    alter table public.date_overrides
      add constraint date_overrides_hours_valid check (
        open_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and close_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and close_time > open_time
        and (
          (break_start is null and break_end is null)
          or (
            break_start is not null
            and break_end is not null
            and break_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
            and break_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
            and break_start > open_time
            and break_end > break_start
            and break_end < close_time
          )
        )
      );
  end if;
end
$$;

drop trigger if exists date_overrides_set_updated_at on public.date_overrides;
create trigger date_overrides_set_updated_at
  before update on public.date_overrides
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. RLS
-- ----------------------------------------------------------------------------
alter table public.date_overrides enable row level security;

-- Clientes precisam ler as exceções para calcular os dias disponíveis.
drop policy if exists "date_overrides_select_authenticated" on public.date_overrides;
create policy "date_overrides_select_authenticated"
  on public.date_overrides for select to authenticated
  using (true);

-- Escrita direta restrita às administradoras; o app usa as RPCs abaixo (auditoria).
drop policy if exists "date_overrides_write_admin" on public.date_overrides;
create policy "date_overrides_write_admin"
  on public.date_overrides for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. RPCs (administradora e Admin Manager, via is_admin())
-- ----------------------------------------------------------------------------
create or replace function public.save_date_override(
  p_date date,
  p_mode text,
  p_open text,
  p_close text,
  p_break_start text,
  p_break_end text,
  p_reason text
)
returns public.date_overrides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_previous public.date_overrides;
  v_result public.date_overrides;
begin
  if not public.is_admin() then
    raise exception 'Somente a administradora pode configurar datas especiais.';
  end if;

  if p_date is null then
    raise exception 'Informe a data.';
  end if;

  if p_mode is null or p_mode not in ('open', 'closed') then
    raise exception 'Escolha liberar ou fechar a data.';
  end if;

  if p_date < current_date then
    raise exception 'Não é possível configurar uma data passada.';
  end if;

  if p_open is null or p_close is null
     or p_open !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or p_close !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or p_close <= p_open then
    raise exception 'Informe abertura e fechamento no formato HH:MM.';
  end if;

  if (p_break_start is null or trim(p_break_start) = '')
     <> (p_break_end is null or trim(p_break_end) = '') then
    raise exception 'Preencha início e fim da pausa, ou deixe os dois vazios.';
  end if;

  if p_break_start is not null and trim(p_break_start) <> '' then
    if p_break_start !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or p_break_end !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or p_break_start <= p_open
       or p_break_end <= p_break_start
       or p_break_end >= p_close then
      raise exception 'A pausa precisa ficar dentro do horário informado.';
    end if;
  end if;

  select * into v_previous from public.date_overrides where date = p_date;

  insert into public.date_overrides
    (date, mode, open_time, close_time, break_start, break_end, reason, created_by)
  values
    (p_date,
     p_mode,
     p_open,
     p_close,
     nullif(trim(p_break_start), ''),
     nullif(trim(p_break_end), ''),
     nullif(trim(p_reason), ''),
     auth.uid())
  on conflict (date) do update
    set mode = excluded.mode,
        open_time = excluded.open_time,
        close_time = excluded.close_time,
        break_start = excluded.break_start,
        break_end = excluded.break_end,
        reason = excluded.reason,
        updated_at = now()
  returning * into v_result;

  perform public.record_admin_action(
    case when v_previous.id is null then 'criar_data_especial' else 'editar_data_especial' end,
    'date_overrides',
    p_date::text,
    jsonb_build_object('data', p_date::text, 'acao', p_mode, 'motivo', v_result.reason)
  );

  return v_result;
end;
$$;

revoke all on function public.save_date_override(date, text, text, text, text, text, text) from public;
grant execute on function public.save_date_override(date, text, text, text, text, text, text) to authenticated;

create or replace function public.delete_date_override(p_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_previous public.date_overrides;
begin
  if not public.is_admin() then
    raise exception 'Somente a administradora pode configurar datas especiais.';
  end if;

  select * into v_previous from public.date_overrides where date = p_date;
  if not found then
    return;
  end if;

  delete from public.date_overrides where date = p_date;

  perform public.record_admin_action(
    'remover_data_especial',
    'date_overrides',
    p_date::text,
    jsonb_build_object('data', p_date::text, 'acao', v_previous.mode)
  );
end;
$$;

revoke all on function public.delete_date_override(date) from public;
grant execute on function public.delete_date_override(date) to authenticated;
