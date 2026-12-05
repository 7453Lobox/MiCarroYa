-- ============================================================================
-- MiCarroYa · 0005 · Row Level Security
-- La matriz de acceso del documento de arquitectura, aplicada en PostgreSQL.
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.vehicle_private enable row level security;
alter table public.vehicle_images enable row level security;
alter table public.seller_submissions enable row level security;
alter table public.submission_images enable row level security;
alter table public.submission_documents enable row level security;
alter table public.leads enable row level security;
alter table public.commissions enable row level security;
alter table public.content_blocks enable row level security;
alter table public.settings enable row level security;
alter table public.api_keys enable row level security;
alter table public.audit_log enable row level security;
alter table public.data_access_log enable row level security;

-- ----------------------------------------------------------------------------
-- profiles
-- ----------------------------------------------------------------------------

drop policy if exists profiles_select_self_or_team on public.profiles;
create policy profiles_select_self_or_team
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.can_manage_team());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists profiles_update_team on public.profiles;
create policy profiles_update_team
  on public.profiles for update
  to authenticated
  using (public.can_manage_team())
  with check (public.can_manage_team());

drop policy if exists profiles_delete_team on public.profiles;
create policy profiles_delete_team
  on public.profiles for delete
  to authenticated
  using (
    public.can_manage_team()
    and id <> auth.uid()
    and role <> 'super_admin'
  );

-- ----------------------------------------------------------------------------
-- vehicles
-- ----------------------------------------------------------------------------

drop policy if exists vehicles_public_read on public.vehicles;
create policy vehicles_public_read
  on public.vehicles for select
  to anon, authenticated
  using (visible and not deleted and status in ('available', 'sold'));

-- El vendedor NO hereda la visibilidad total del personal: solo ve sus
-- vehículos asignados (además de los publicados, por la política pública).
drop policy if exists vehicles_staff_read on public.vehicles;
create policy vehicles_staff_read
  on public.vehicles for select
  to authenticated
  using (
    public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    or seller_id = auth.uid()
  );

drop policy if exists vehicles_insert on public.vehicles;
create policy vehicles_insert
  on public.vehicles for insert
  to authenticated
  with check (
    public.can_edit_vehicles()
    or (public.current_role() = 'seller' and seller_id = auth.uid())
  );

drop policy if exists vehicles_update on public.vehicles;
create policy vehicles_update
  on public.vehicles for update
  to authenticated
  using (
    public.can_edit_vehicles()
    or (public.current_role() = 'seller' and seller_id = auth.uid())
  )
  with check (
    public.can_edit_vehicles()
    or (public.current_role() = 'seller' and seller_id = auth.uid())
  );

drop policy if exists vehicles_delete on public.vehicles;
create policy vehicles_delete
  on public.vehicles for delete
  to authenticated
  using (public.can_manage_team());

-- ----------------------------------------------------------------------------
-- vehicle_private (precio de compra, comisión, placa, VIN)
-- ----------------------------------------------------------------------------

drop policy if exists vehicle_private_finance on public.vehicle_private;
create policy vehicle_private_finance
  on public.vehicle_private for all
  to authenticated
  using (public.can_set_commissions())
  with check (public.can_set_commissions());

-- ----------------------------------------------------------------------------
-- vehicle_images
-- ----------------------------------------------------------------------------

drop policy if exists vehicle_images_read on public.vehicle_images;
create policy vehicle_images_read
  on public.vehicle_images for select
  to anon, authenticated
  using (exists (
    select 1 from public.vehicles v where v.id = vehicle_id
  ));

drop policy if exists vehicle_images_insert on public.vehicle_images;
create policy vehicle_images_insert
  on public.vehicle_images for insert
  to authenticated
  with check (
    public.can_edit_vehicles()
    or exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.seller_id = auth.uid()
    )
  );

drop policy if exists vehicle_images_update on public.vehicle_images;
create policy vehicle_images_update
  on public.vehicle_images for update
  to authenticated
  using (
    public.can_edit_vehicles()
    or exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.seller_id = auth.uid()
    )
  )
  with check (
    public.can_edit_vehicles()
    or exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.seller_id = auth.uid()
    )
  );

drop policy if exists vehicle_images_delete on public.vehicle_images;
create policy vehicle_images_delete
  on public.vehicle_images for delete
  to authenticated
  using (
    public.can_manage_team()
    or exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.seller_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- seller_submissions
-- ----------------------------------------------------------------------------

drop policy if exists seller_submissions_read on public.seller_submissions;
create policy seller_submissions_read
  on public.seller_submissions for select
  to authenticated
  using (
    seller_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  );

drop policy if exists seller_submissions_insert on public.seller_submissions;
create policy seller_submissions_insert
  on public.seller_submissions for insert
  to authenticated
  with check (
    seller_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  );

drop policy if exists seller_submissions_update on public.seller_submissions;
create policy seller_submissions_update
  on public.seller_submissions for update
  to authenticated
  using (
    seller_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  )
  with check (
    seller_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  );

drop policy if exists seller_submissions_delete on public.seller_submissions;
create policy seller_submissions_delete
  on public.seller_submissions for delete
  to authenticated
  using (
    (seller_id = auth.uid() and status in ('draft', 'withdrawn'))
    or public.can_manage_team()
  );

-- ----------------------------------------------------------------------------
-- submission_images / submission_documents
-- ----------------------------------------------------------------------------

drop policy if exists submission_images_read on public.submission_images;
create policy submission_images_read
  on public.submission_images for select
  to authenticated
  using (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        s.seller_id = auth.uid()
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ));

drop policy if exists submission_images_write on public.submission_images;
create policy submission_images_write
  on public.submission_images for all
  to authenticated
  using (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        (s.seller_id = auth.uid() and s.status in ('draft', 'submitted'))
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ))
  with check (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        (s.seller_id = auth.uid() and s.status in ('draft', 'submitted'))
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ));

drop policy if exists submission_documents_read on public.submission_documents;
create policy submission_documents_read
  on public.submission_documents for select
  to authenticated
  using (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        s.seller_id = auth.uid()
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ));

drop policy if exists submission_documents_write on public.submission_documents;
create policy submission_documents_write
  on public.submission_documents for all
  to authenticated
  using (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        (s.seller_id = auth.uid() and s.status in ('draft', 'submitted'))
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ))
  with check (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        (s.seller_id = auth.uid() and s.status in ('draft', 'submitted'))
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ));

-- ----------------------------------------------------------------------------
-- leads
-- ----------------------------------------------------------------------------

drop policy if exists leads_read on public.leads;
create policy leads_read
  on public.leads for select
  to authenticated
  using (
    public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    or assigned_to = auth.uid()
    or customer_id = auth.uid()
  );

drop policy if exists leads_insert on public.leads;
create policy leads_insert
  on public.leads for insert
  to authenticated
  with check (
    customer_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  );

drop policy if exists leads_update on public.leads;
create policy leads_update
  on public.leads for update
  to authenticated
  using (
    public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    or assigned_to = auth.uid()
  )
  with check (
    public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    or assigned_to = auth.uid()
  );

drop policy if exists leads_delete on public.leads;
create policy leads_delete
  on public.leads for delete
  to authenticated
  using (public.can_manage_team());

-- ----------------------------------------------------------------------------
-- commissions
-- ----------------------------------------------------------------------------

drop policy if exists commissions_read on public.commissions;
create policy commissions_read
  on public.commissions for select
  to authenticated
  using (public.can_set_commissions());

drop policy if exists commissions_write on public.commissions;
create policy commissions_write
  on public.commissions for all
  to authenticated
  using (public.can_set_commissions())
  with check (public.can_set_commissions());

-- ----------------------------------------------------------------------------
-- content_blocks
-- ----------------------------------------------------------------------------

drop policy if exists content_blocks_public_read on public.content_blocks;
create policy content_blocks_public_read
  on public.content_blocks for select
  to anon, authenticated
  using (status = 'published');

drop policy if exists content_blocks_staff_read on public.content_blocks;
create policy content_blocks_staff_read
  on public.content_blocks for select
  to authenticated
  using (public.can_edit_content());

drop policy if exists content_blocks_write on public.content_blocks;
create policy content_blocks_write
  on public.content_blocks for all
  to authenticated
  using (public.can_edit_content())
  with check (public.can_edit_content());

-- ----------------------------------------------------------------------------
-- settings
-- ----------------------------------------------------------------------------

drop policy if exists settings_public_read on public.settings;
create policy settings_public_read
  on public.settings for select
  to anon, authenticated
  using (is_public);

drop policy if exists settings_staff_read on public.settings;
create policy settings_staff_read
  on public.settings for select
  to authenticated
  using (public.is_business_staff());

drop policy if exists settings_write on public.settings;
create policy settings_write
  on public.settings for all
  to authenticated
  using (public.can_edit_content())
  with check (public.can_edit_content());

-- ----------------------------------------------------------------------------
-- api_keys (solo Super Admin)
-- ----------------------------------------------------------------------------

drop policy if exists api_keys_super_admin on public.api_keys;
create policy api_keys_super_admin
  on public.api_keys for all
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- audit_log (append-only)
-- ----------------------------------------------------------------------------

drop policy if exists audit_log_read on public.audit_log;
create policy audit_log_read
  on public.audit_log for select
  to authenticated
  using (public.can_view_audit());

drop policy if exists audit_log_insert on public.audit_log;
create policy audit_log_insert
  on public.audit_log for insert
  to authenticated
  with check (actor = auth.uid());

-- No hay políticas de UPDATE ni DELETE: la auditoría es inmutable desde la API.

-- ----------------------------------------------------------------------------
-- data_access_log
-- ----------------------------------------------------------------------------

drop policy if exists data_access_log_read on public.data_access_log;
create policy data_access_log_read
  on public.data_access_log for select
  to authenticated
  using (public.is_super_admin());
