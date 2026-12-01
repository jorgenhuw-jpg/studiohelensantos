-- ============================================================================
-- STUDIO HELEN SANTOS — 22. TRANSFERÊNCIA DA INSCRIÇÃO DE PUSH
-- Programador Jorge Rodrigues - 01/12/2026.
-- Executar depois de 21_admin_push.sql.
--
-- O endpoint de Web Push identifica o navegador/aparelho, não a conta. Quando a
-- mesma pessoa usa o mesmo aparelho com outra conta (por exemplo, cliente e
-- depois Admin Manager), o upsert direto esbarra na RLS porque a linha pertence
-- à conta anterior. Esta RPC grava a inscrição de forma atômica:
--
--   • remove a inscrição antiga do mesmo endpoint;
--   • grava a inscrição para a conta autenticada.
--
-- Regras de acesso:
--   • admin / admin_manager podem assumir o aparelho de outra conta (caso do
--     aparelho do salão);
--   • cliente só pode mexer na própria inscrição. Se o aparelho estiver inscrito
--     em outra conta, recebe uma mensagem clara em vez de um erro genérico.
--
-- Script idempotente: pode ser reexecutado sem duplicar estruturas.
-- ============================================================================

create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sessão inválida. Entre novamente.';
  end if;

  if coalesce(btrim(p_endpoint), '') = ''
     or coalesce(btrim(p_p256dh), '') = ''
     or coalesce(btrim(p_auth), '') = '' then
    raise exception 'Inscrição de notificação inválida.';
  end if;

  -- Cliente não pode assumir a inscrição de outra conta (evita sequestrar o
  -- endpoint de outra pessoa).
  if not public.is_admin() then
    if exists (
      select 1
      from public.push_subscriptions
      where endpoint = p_endpoint
        and user_id <> v_user_id
    ) then
      raise exception 'Este aparelho já está inscrito em outra conta. Desative as notificações nessa conta antes de ativar aqui.';
    end if;
  end if;

  delete from public.push_subscriptions where endpoint = p_endpoint;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (
    v_user_id,
    btrim(p_endpoint),
    btrim(p_p256dh),
    btrim(p_auth),
    nullif(btrim(coalesce(p_user_agent, '')), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.save_push_subscription(text, text, text, text) is
  'Grava ou transfere a inscrição de Web Push do navegador para a conta autenticada.';

revoke all on function public.save_push_subscription(text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
