-- ============================================================================
-- HOTFIX — Corrige audit_row_change() (erro "Column \"key\" does not exist")
-- Programador Jorge Rodrigues - 28/11/2026.
-- Executar no SQL Editor do Supabase.
--
-- Motivo: jsonb_object_keys() retorna coluna com nome da função, não "key".
-- O trigger audit_expenses (e demais audit_*) falhava ao inserir/atualizar/excluir.
-- ============================================================================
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

-- Verificação (opcional): confirmar que a função foi atualizada.
-- select proname, prosrc from pg_proc where proname = 'audit_row_change';
