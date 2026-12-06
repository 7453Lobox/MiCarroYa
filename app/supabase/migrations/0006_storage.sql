-- ============================================================================
-- MiCarroYa · 0006 · Storage
-- Bucket público para fotos publicadas y bucket privado para documentos.
--
-- Convenciones de ruta:
--   vehicle-images/{auth.uid()}/{uuid}.{ext}        fotos subidas desde el panel
--   vehicle-images/seed/{slug}/{n}.{ext}            fotos del seed (service role)
--   seller-documents/{auth.uid()}/{submission}/{x}  documentos privados
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'vehicle-images',
    'vehicle-images',
    true,
    8388608,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'seller-documents',
    'seller-documents',
    false,
    10485760,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  )
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- vehicle-images (público)
-- ----------------------------------------------------------------------------

drop policy if exists vehicle_images_storage_read on storage.objects;
create policy vehicle_images_storage_read
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'vehicle-images');

drop policy if exists vehicle_images_storage_insert on storage.objects;
create policy vehicle_images_storage_insert
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'vehicle-images'
    and public.is_business_staff()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists vehicle_images_storage_update on storage.objects;
create policy vehicle_images_storage_update
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'vehicle-images'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  )
  with check (
    bucket_id = 'vehicle-images'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  );

drop policy if exists vehicle_images_storage_delete on storage.objects;
create policy vehicle_images_storage_delete
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'vehicle-images'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  );

-- ----------------------------------------------------------------------------
-- seller-documents (privado)
-- ----------------------------------------------------------------------------

drop policy if exists seller_documents_storage_read on storage.objects;
create policy seller_documents_storage_read
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'seller-documents'
    and (
      owner::text = auth.uid()::text
      or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    )
  );

drop policy if exists seller_documents_storage_insert on storage.objects;
create policy seller_documents_storage_insert
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'seller-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists seller_documents_storage_update on storage.objects;
create policy seller_documents_storage_update
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'seller-documents'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  )
  with check (
    bucket_id = 'seller-documents'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  );

drop policy if exists seller_documents_storage_delete on storage.objects;
create policy seller_documents_storage_delete
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'seller-documents'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  );
