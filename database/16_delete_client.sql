-- ============================================================================
-- STUDIO HELEN SANTOS — 16. EXCLUSÃO DE CADASTRO DE CLIENTE
-- Programador Jorge Rodrigues - 28/11/2026.
-- Executar depois de 15_promotional_package_validity.sql.
--
-- Regras aprovadas:
--   • Administradora e Admin Manager podem excluir cadastro de CLIENTE.
--   • Não é permitido excluir a própria conta nem contas administrativas.
--   • A exclusão remove o usuário de auth.users; o perfil e os dados ligados
--     a ele (agendamentos, anamnese, fidelidade e resgates) são removidos em cascata.
--   • A ação é registrada em admin_audit_log antes da exclusão.
--
-- Este script é idempotente: pode ser reexecutado sem duplicar estruturas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. RPC de exclusão
-- ----------------------------------------------------------------------------
create or replace function public.delete_client(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.users;
  v_actor_email text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Somente a administradora ou o Admin Manager pode excluir cadastros.';
  end if;

  if p_client_id = auth.uid() then
    raise exception 'Você não pode excluir o seu próprio cadastro.';
  end if;

  select *
    into v_target
    from public.users
   where id = p_client_id;

  if not found then
    raise exception 'Cliente não encontrado.';
  end if;

  if v_target.role <> 'client' then
    raise exception 'Somente cadastros de clientes podem ser excluídos.';
  end if;

  select email into v_actor_email from public.users where id = auth.uid();

  perform public.record_admin_action(
    'excluir_cliente',
    'users',
    p_client_id::text,
    jsonb_build_object(
      'nome', v_target.name,
      'email', v_target.email,
      'autor', coalesce(v_actor_email, '')
    )
  );

  delete from auth.users where id = p_client_id;
end;
$$;

revoke all on function public.delete_client(uuid) from public;
grant execute on function public.delete_client(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Conferência
-- ----------------------------------------------------------------------------
select proname, prosecdef
  from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname = 'delete_client';
