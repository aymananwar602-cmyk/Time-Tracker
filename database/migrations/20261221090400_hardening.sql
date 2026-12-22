-- Findings of the QA audit, fixed in the database so that no client can get around them.

/* 1. Nobody approves or corrects their own time. Another manager or an admin has to do it. */
create or replace function public.correct_time_entry(
  p_entry uuid, p_clock_in timestamptz, p_clock_out timestamptz, p_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_manager() then perform private.fail(403, 'Only managers can do this'); end if;
  if exists (select 1 from public.time_entries where id = p_entry and user_id = (select auth.uid())) then
    perform private.fail(403, 'Another manager has to correct your own time');
  end if;
  if char_length(btrim(coalesce(p_note, ''))) < 3 then
    perform private.fail(400, 'A note is required for every correction');
  end if;
  if p_clock_in is null or p_clock_out is null or p_clock_out <= p_clock_in then
    perform private.fail(400, 'Clock-out must be after clock-in');
  end if;
  if p_clock_out > now() then perform private.fail(400, 'Clock-out cannot be in the future'); end if;
  if p_clock_out - p_clock_in > interval '24 hours' then
    perform private.fail(400, 'An entry cannot be longer than 24 hours');
  end if;

  update public.time_entries
  set clock_in = p_clock_in, clock_out = p_clock_out, status = 'corrected',
      corrected_by = auth.uid(), correction_note = btrim(p_note)
  where id = p_entry;
  if not found then perform private.fail(404, 'Time entry not found'); end if;

  update public.breaks set end_at = greatest(start_at, p_clock_out)
  where time_entry_id = p_entry and end_at is null;
  return p_entry;
exception when exclusion_violation then
  perform private.fail(409, 'These times overlap another entry of this employee');
end $$;

create or replace function public.approve_time_entry(p_entry uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_entry public.time_entries;
begin
  if not private.is_manager() then perform private.fail(403, 'Only managers can do this'); end if;
  select * into v_entry from public.time_entries where id = p_entry for update;
  if v_entry.id is null then perform private.fail(404, 'Time entry not found'); end if;
  if v_entry.user_id = (select auth.uid()) then
    perform private.fail(403, 'Another manager has to approve your own time');
  end if;
  if v_entry.clock_out is null then perform private.fail(409, 'This entry is still running'); end if;
  if v_entry.status = 'approved' then perform private.fail(409, 'This entry is already approved'); end if;

  update public.time_entries set status = 'approved' where id = p_entry;
  return p_entry;
end $$;

/*
 * 2. A shift with recorded time keeps its employee. Moving it to someone else left the first
 * person's entry linked to another person's plan, which broke their late and overtime figures.
 */
create or replace function private.keep_worked_shifts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.time_entries where shift_id = new.id) then
    if new.cancelled_at is not null and old.cancelled_at is null then
      perform private.fail(409, 'This shift already has recorded time and cannot be cancelled');
    end if;
    if new.user_id <> old.user_id then
      perform private.fail(409, 'This shift already has recorded time and cannot move to another employee');
    end if;
  end if;
  return new;
end $$;

drop trigger keep_worked_shifts on public.shifts;
create trigger keep_worked_shifts before update of cancelled_at, user_id on public.shifts
  for each row execute function private.keep_worked_shifts();

/* 3. A profile photo must be a file in the person's own folder, not someone else's picture. */
drop policy "Edit own profile" on public.profiles;
create policy "Edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and (avatar_path is null or avatar_path like (select auth.uid())::text || '/%')
  );
