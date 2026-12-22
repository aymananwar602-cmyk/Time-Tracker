-- Accounts ---------------------------------------------------------------------------------------

/* Everyone starts as an employee. The role is never read from what the person sent. */
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(
    nullif(left(btrim(new.raw_user_meta_data ->> 'name'), 80), ''),
    rpad(split_part(new.email, '@', 1), 2, '_')
  ));
  return new;
end $$;

create trigger create_profile after insert on auth.users
  for each row execute function private.create_profile();

/* Copies the role into app_metadata, which Supabase Auth puts in every JWT and users cannot edit. */
create function private.sync_role_claim() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', new.role)
  where id = new.id;
  return new;
end $$;

create trigger sync_role_claim after insert or update of role on public.profiles
  for each row execute function private.sync_role_claim();

-- Privileges: nothing by default, then only what is needed ----------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant select on public.profiles, public.shifts, public.time_entries, public.breaks, public.break_rules,
  public.shift_details, public.time_entry_details to authenticated;
grant update (name, avatar_path) on public.profiles to authenticated;
grant insert (user_id, planned_start, planned_end, location) on public.shifts to authenticated;
grant update (user_id, planned_start, planned_end, location, cancelled_at) on public.shifts to authenticated;

grant execute on function
  public.app_timezone(), public.app_context(), public.clock_in(), public.clock_out(),
  public.start_break(uuid), public.end_break(uuid),
  public.correct_time_entry(uuid, timestamptz, timestamptz, text), public.approve_time_entry(uuid),
  public.report_summary(date, date, text, uuid)
to authenticated;

-- Helpers that the views and policies call as the signed-in user.
grant execute on function
  private.is_manager(), private.fail(integer, text), private.late_grace(), private.work_day(timestamptz),
  private.period_start(date, text), private.minutes_between(timestamptz, timestamptz),
  private.required_break(integer), private.missing_break(integer, integer)
to authenticated;

grant all on all tables in schema public to service_role;
grant execute on all functions in schema public, private to service_role;

-- Row level security ------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.shifts enable row level security;
alter table public.time_entries enable row level security;
alter table public.breaks enable row level security;
alter table public.break_rules enable row level security;

create policy "Own profile, or any as manager" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_manager()));
create policy "Edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Own shifts, or any as manager" on public.shifts for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_manager()));
create policy "Managers plan shifts" on public.shifts for insert to authenticated
  with check ((select private.is_manager()));
create policy "Managers change shifts" on public.shifts for update to authenticated
  using ((select private.is_manager())) with check ((select private.is_manager()));

create policy "Own entries, or any as manager" on public.time_entries for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_manager()));

create policy "Breaks of visible entries" on public.breaks for select to authenticated
  using (exists (select 1 from public.time_entries e where e.id = time_entry_id));

create policy "Everyone reads the break rules" on public.break_rules for select to authenticated using (true);

-- Storage -----------------------------------------------------------------------------------------

-- Avatars have random file names and are served by URL. Exports are private to managers.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 3145728, array['image/jpeg', 'image/png', 'image/webp']),
  ('exports', 'exports', false, 10485760, array['text/csv'])
on conflict (id) do nothing;

create policy "Read own avatar files" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Upload own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Delete own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Managers read exports" on storage.objects for select to authenticated
  using (bucket_id = 'exports' and (select private.is_manager()));
create policy "Managers save exports" on storage.objects for insert to authenticated
  with check (bucket_id = 'exports' and (select private.is_manager()));

-- Realtime ----------------------------------------------------------------------------------------

-- Row level security applies to these events too, so only managers hear about other people.
alter publication supabase_realtime add table public.time_entries, public.breaks, public.shifts;
