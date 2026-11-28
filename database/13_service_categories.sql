-- ----------------------------------------------------------------------------
-- 13. Categorias de serviços configuráveis
-- ----------------------------------------------------------------------------
-- Admin Manager e Administradora passam a criar/editar categorias pelo app.
-- A categoria é uma tabela própria; serviços e pacotes promocionais continuam
-- sendo registros de public.services, agora com categoria validada por FK.
--
-- Segurança:
--   • leitura: qualquer usuário autenticado (clientes precisam filtrar serviços);
--   • escrita: is_admin() (admin + admin_manager).
--   • exclusão bloqueada quando existir serviço vinculado (ON DELETE RESTRICT).
--   • renomeio propaga para os serviços (ON UPDATE CASCADE).
-- ----------------------------------------------------------------------------

create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_categories_name_not_blank check (btrim(name) <> ''),
  constraint service_categories_sort_order_nonnegative check (sort_order >= 0)
);

comment on table public.service_categories is
  'Categorias configuráveis de serviços/pacotes promocionais.';
comment on column public.service_categories.is_active is
  'Categorias inativas ficam fora dos seletores novos, mas continuam válidas para serviços já cadastrados.';

-- Trigger de updated_at (o script 01 cobre apenas as tabelas originais).
drop trigger if exists service_categories_set_updated_at on public.service_categories;
create trigger service_categories_set_updated_at
  before update on public.service_categories
  for each row execute function public.set_updated_at();

-- Seed apenas se a tabela estiver vazia: se a categoria foi renomeada no app,
-- não readicionamos o nome antigo.
do $$
begin
  if not exists (select 1 from public.service_categories) then
    insert into public.service_categories (name, sort_order)
    values ('Depilação', 0), ('Sobrancelhas', 1);
  end if;
end
$$;

-- Garante que qualquer categoria já usada pelos serviços exista na tabela,
-- sem apagar nem renomear dados reais.
insert into public.service_categories (name, sort_order)
select distinct s.category, 0
from public.services s
where not exists (
  select 1 from public.service_categories sc where sc.name = s.category
)
on conflict (name) do nothing;

-- Remove o CHECK fixo do esquema inicial (se existir).
alter table public.services drop constraint if exists services_category_check;

-- FK para a tabela de categorias. A constraint pode já existir em reexecuções.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'services_category_fkey'
      and conrelid = 'public.services'::regclass
  ) then
    alter table public.services
      add constraint services_category_fkey
      foreign key (category) references public.service_categories (name)
      on update cascade
      on delete restrict;
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- RLS
-- ----------------------------------------------------------------------------
alter table public.service_categories enable row level security;

drop policy if exists "service_categories_select_authenticated" on public.service_categories;
create policy "service_categories_select_authenticated"
  on public.service_categories for select to authenticated
  using (true);

drop policy if exists "service_categories_insert_admin" on public.service_categories;
create policy "service_categories_insert_admin"
  on public.service_categories for insert to authenticated
  with check (public.is_admin());

drop policy if exists "service_categories_update_admin" on public.service_categories;
create policy "service_categories_update_admin"
  on public.service_categories for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "service_categories_delete_admin" on public.service_categories;
create policy "service_categories_delete_admin"
  on public.service_categories for delete to authenticated
  using (public.is_admin());

grant select on public.service_categories to authenticated;
grant insert, update, delete on public.service_categories to authenticated;
