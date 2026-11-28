-- ============================================================================
-- STUDIO HELEN SANTOS — 04. STORAGE (fotos Antes e Depois)
-- Programador Jorge Rodrigues - 15/11/2026.
-- Executar depois de 02_rls.sql (usa public.is_admin()).
-- ============================================================================

-- Bucket privado. As fotos aparecem na vitrine, mas só via URL assinada
-- de curta duração gerada para usuários autenticados.
insert into storage.buckets (id, name, public)
values ('service-images', 'service-images', false)
on conflict (id) do update set public = false;

update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'service-images';

-- Leitura somente para usuários autenticados, limitada a serviços ativos.
-- A administradora também vê fotos de serviços inativos.
drop policy if exists "service_images_public_read" on storage.objects;
drop policy if exists "service_images_auth_read" on storage.objects;
create policy "service_images_auth_read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'service-images'
    and (
      public.is_admin()
      or exists (
        select 1
        from public.services s
        where s.id::text = (storage.foldername(name))[1]
          and s.is_active
      )
    )
  );

-- Somente a administradora envia/altera/remove fotos.
drop policy if exists "service_images_admin_insert" on storage.objects;
create policy "service_images_admin_insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'service-images' and public.is_admin());

drop policy if exists "service_images_admin_update" on storage.objects;
create policy "service_images_admin_update"
  on storage.objects for update to authenticated
  using (bucket_id = 'service-images' and public.is_admin())
  with check (bucket_id = 'service-images' and public.is_admin());

drop policy if exists "service_images_admin_delete" on storage.objects;
create policy "service_images_admin_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'service-images' and public.is_admin());
