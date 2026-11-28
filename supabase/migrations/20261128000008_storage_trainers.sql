-- Venue managers may upload trainer photos into media/trainers/...
create policy "media trainers manager write" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media' and (storage.foldername(name))[1] = 'trainers'
    and exists (select 1 from public.venue_staff s where s.user_id = auth.uid() and s.staff_role = 'manager')
  );
