-- The only ways to change recorded time. Employees and managers have no write access to
-- time_entries or breaks, so nobody can send their own timestamp, not even past the API.
--
-- SQLSTATE PTxyz makes the Data API answer with HTTP status xyz.

/* Reads the role from the JWT and confirms it in the database, so a demotion works at once. */
create function private.is_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') in ('manager', 'admin')
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and role in ('manager', 'admin')
    )
$$;

create function private.fail(p_status integer, p_message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'PT' || p_status, message = p_message;
end $$;

create function public.clock_in() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_shift uuid;
  v_entry uuid;
begin
  if v_user is null then perform private.fail(401, 'Sign in to continue'); end if;
  if exists (select 1 from public.time_entries where user_id = v_user and clock_out is null) then
    perform private.fail(409, 'You are already clocked in');
  end if;

  -- Today's shift, or a night shift from yesterday that is still running.
  select id into v_shift
  from public.shifts
  where user_id = v_user and cancelled_at is null
    and (private.work_day(planned_start) = private.work_day(now()) or now() between planned_start and planned_end)
  order by planned_end < now(), abs(extract(epoch from planned_start - now()))
  limit 1;

  insert into public.time_entries (user_id, shift_id) values (v_user, v_shift) returning id into v_entry;
  return v_entry;
exception when exclusion_violation then
  -- Two taps at the same moment: the second one loses here.
  perform private.fail(409, 'You are already clocked in');
end $$;

create function public.clock_out() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_entry uuid;
begin
  select id into v_entry from public.time_entries
  where user_id = auth.uid() and clock_out is null for update;
  if v_entry is null then perform private.fail(409, 'You are not clocked in'); end if;

  update public.breaks set end_at = now() where time_entry_id = v_entry and end_at is null;
  update public.time_entries set clock_out = now() where id = v_entry;
  return v_entry;
end $$;

create function public.start_break(p_entry uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_entry public.time_entries;
  v_break uuid;
begin
  select * into v_entry from public.time_entries where id = p_entry and user_id = auth.uid() for update;
  if v_entry.id is null then perform private.fail(404, 'Time entry not found'); end if;
  if v_entry.clock_out is not null then perform private.fail(409, 'This time entry is already closed'); end if;
  if exists (select 1 from public.breaks where time_entry_id = p_entry and end_at is null) then
    perform private.fail(409, 'A break is already running');
  end if;

  insert into public.breaks (time_entry_id) values (p_entry) returning id into v_break;
  return v_break;
end $$;

create function public.end_break(p_break uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_break public.breaks;
begin
  select b.* into v_break
  from public.breaks b join public.time_entries e on e.id = b.time_entry_id
  where b.id = p_break and e.user_id = auth.uid() for update of b;
  if v_break.id is null then perform private.fail(404, 'Break not found'); end if;
  if v_break.end_at is not null then perform private.fail(409, 'This break has already ended'); end if;

  update public.breaks set end_at = now() where id = p_break;
  return p_break;
end $$;

create function public.correct_time_entry(
  p_entry uuid, p_clock_in timestamptz, p_clock_out timestamptz, p_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_manager() then perform private.fail(403, 'Only managers can do this'); end if;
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

  -- Correcting a forgotten clock-out also ends the break that was still running.
  update public.breaks set end_at = greatest(start_at, p_clock_out)
  where time_entry_id = p_entry and end_at is null;
  return p_entry;
exception when exclusion_violation then
  perform private.fail(409, 'These times overlap another entry of this employee');
end $$;

create function public.approve_time_entry(p_entry uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_entry public.time_entries;
begin
  if not private.is_manager() then perform private.fail(403, 'Only managers can do this'); end if;
  select * into v_entry from public.time_entries where id = p_entry for update;
  if v_entry.id is null then perform private.fail(404, 'Time entry not found'); end if;
  if v_entry.clock_out is null then perform private.fail(409, 'This entry is still running'); end if;
  if v_entry.status = 'approved' then perform private.fail(409, 'This entry is already approved'); end if;

  update public.time_entries set status = 'approved' where id = p_entry;
  return p_entry;
end $$;

/* Recorded time keeps its shift, so a shift that someone worked cannot be cancelled. */
create function private.keep_worked_shifts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.time_entries where shift_id = new.id) then
    perform private.fail(409, 'This shift already has recorded time and cannot be cancelled');
  end if;
  return new;
end $$;

create trigger keep_worked_shifts before update of cancelled_at on public.shifts
  for each row when (new.cancelled_at is not null and old.cancelled_at is null)
  execute function private.keep_worked_shifts();

/* One row per employee and period. Returned as one value, so no row limit can cut a report short. */
create function public.report_summary(p_from date, p_to date, p_period text, p_user uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not private.is_manager() then perform private.fail(403, 'Only managers can do this'); end if;
  return (
    with worked as (
      select user_id, private.period_start(work_date, p_period) as period,
        count(*) as entries, sum(worked_minutes) as worked, sum(break_minutes) as breaks,
        sum(overtime_minutes) as overtime, count(*) filter (where late_minutes > 0) as late_count,
        sum(late_minutes) as late, count(*) filter (where status = 'pending' and clock_out is not null) as pending
      from public.time_entry_details
      where work_date between p_from and p_to and (p_user is null or user_id = p_user)
      group by 1, 2
    ),
    planned as (
      select user_id, private.period_start(work_date, p_period) as period, sum(planned_minutes) as planned
      from public.shift_details
      where work_date between p_from and p_to and cancelled_at is null
        and (p_user is null or user_id = p_user)
      group by 1, 2
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'periodStart', period, 'userId', user_id, 'employeeName', p.name, 'avatarPath', p.avatar_path,
      'entries', coalesce(entries, 0), 'pendingEntries', coalesce(pending, 0),
      'workedMinutes', coalesce(worked, 0), 'plannedMinutes', coalesce(planned, 0),
      'breakMinutes', coalesce(breaks, 0), 'overtimeMinutes', coalesce(overtime, 0),
      'lateArrivals', coalesce(late_count, 0), 'lateMinutes', coalesce(late, 0)
    ) order by period, p.name), '[]'::jsonb)
    from worked full join planned using (user_id, period)
    join public.profiles p on p.id = user_id
  );
end $$;
