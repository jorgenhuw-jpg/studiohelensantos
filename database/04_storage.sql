-- ============================================================================
-- STUDIO HELEN SANTOS — 04. STORAGE (fotos Antes e Depois)
-- Programador Jorge Rodrigues - 15/11/2026.
-- Executar depois de 02_rls.sql (usa public.is_admin()).
-- ============================================================================

-- Bucket público para leitura das fotos de antes/depois dos serviços.
insert into storage.buckets (id, name, public)
values ('service-images', 'service-images', true)
on conflict (id) do update set public = true;

-- Leitura liberada (as fotos aparecem na vitrine de serviços).
drop policy if exists "service_images_public_read" on storage.objects;
create policy "service_images_public_read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'service-images');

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