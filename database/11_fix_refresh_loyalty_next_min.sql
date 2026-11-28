-- ============================================================================
-- STUDIO HELEN SANTOS — 11. CORREÇÃO DO RECÁLCULO DE next_min
-- Programador Jorge Rodrigues - 22/11/2026.
--
-- Motivo: o papel `authenticator` do Supabase carrega o pg-safeupdate, que
-- rejeita UPDATE/DELETE sem cláusula WHERE mesmo dentro de funções
-- SECURITY DEFINER. Sem o filtro, salvar/excluir níveis do ranking retornava:
--   {"code":"21000","message":"UPDATE requires a WHERE clause"}
--
-- Este script é idempotente: pode ser executado quantas vezes for necessário.
-- ============================================================================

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

  -- O `where true` satisfaz o pg-safeupdate sem alterar o resultado:
  -- todas as linhas continuam sendo recalculadas.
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

-- Conferência: deve retornar 5 linhas e níveis encadeados.
select min_points, max_points, name, next_min
from public.loyalty_levels
order by min_points;
