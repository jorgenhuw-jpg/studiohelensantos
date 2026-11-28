-- ============================================================================
-- STUDIO HELEN SANTOS — 19. DIAGNÓSTICO DAS FOTOS DA VITRINE
-- Programador Jorge Rodrigues - 28/11/2026.
-- Executar depois de 18_security_hardening.sql.
--
-- • Flag `photo_diagnostics_enabled` em salon_settings (padrão: desligado);
-- • Só o Admin Manager pode ligar/desligar, via RPC;
-- • O trigger de auditoria existente em salon_settings registra a alteração;
-- • Nenhuma credencial ou URL é gravada no banco.
--
-- Script idempotente: pode ser reexecutado sem duplicar estruturas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Flag de diagnóstico
-- ----------------------------------------------------------------------------
alter table public.salon_settings
  add column if not exists photo_diagnostics_enabled boolean not null default false;

comment on column public.salon_settings.photo_diagnostics_enabled is
  'Quando ativo, a vitrine mostra status/erro do carregamento das fotos. Uso temporário do Admin Manager.';

-- ----------------------------------------------------------------------------
-- 2. RPC exclusiva do Admin Manager
-- ----------------------------------------------------------------------------
create or replace function public.set_photo_diagnostics_enabled(p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text;
begin
  if auth.uid() is null or not public.is_manager() then
    raise exception 'Somente o Admin Manager pode alterar o diagnóstico de fotos.';
  end if;

  select id::text into v_id from public.salon_settings limit 1;

  if v_id is null then
    raise exception 'O salão ainda não foi configurado.';
  end if;

  update public.salon_settings
     set photo_diagnostics_enabled = p_enabled
   where id::text = v_id;

  return p_enabled;
end;
$$;

revoke all on function public.set_photo_diagnostics_enabled(boolean) from public;
grant execute on function public.set_photo_diagnostics_enabled(boolean) to authenticated;
