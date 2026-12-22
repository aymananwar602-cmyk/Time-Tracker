-- Demo data: 1 admin, 1 manager and 6 employees. The two full weeks before the current one, this week so far
-- and next week's shifts, with breaks, overtime, late arrivals, skipped breaks, a missed shift and two
-- corrections.
--
-- Safe to run again, and additive only:
--   * Accounts are created only when they do not exist yet. Existing accounts, passwords and profiles stay
--     exactly as they are.
--   * A day is filled in only for a person who has no shift and no time entry that day yet, so recorded time
--     and other people's data are never changed or removed.
--   * Nothing is deleted.
-- Run it again on a later day to extend the demo up to that day.
--
-- For local and demo projects. The password below is public. Supabase stores only its bcrypt hash.

do $$
declare
  c_password constant text := 'TimeTracker-2026';
  c_tz constant text := public.app_timezone();
  v_today date := (now() at time zone c_tz)::date;
  v_week date := v_today - extract(dow from v_today)::int; -- this week's Sunday
  person record;
  v_user uuid;
  v_day date;
  v_index int;      -- workday number since the first seeded week, drives the variations
  v_start timestamptz;
  v_end timestamptz;
  v_in timestamptz;
  v_out timestamptz;
  v_shift uuid;
  v_entry uuid;
  v_break_at timestamptz;
  v_late int;
  v_extra int;
  v_break int;
  v_status public.entry_status;
  v_note text;
begin
  create temporary table seed_people (
    id uuid, key text, name text, role public.user_role, hours numeric, starts time, length interval, location text,
    late int[], extra int[], pause int[]
  ) on commit drop;

  -- late: minutes after the planned start, extra: minutes after the planned end, pause: break minutes.
  -- Each list repeats over the workdays.
  insert into seed_people values
    ('10000000-0000-4000-8000-000000000001', 'admin',    'Laila Mansour',  'admin',    40, null,    null, null, null, null, null),
    ('10000000-0000-4000-8000-000000000002', 'manager',  'Karim Nassar',   'manager',  40, null,    null, null, null, null, null),
    ('10000000-0000-4000-8000-000000000003', 'employee', 'Omar Hassan',    'employee', 40, '09:00', '8.5 hours', 'Cairo HQ',
      '{-4,2,-7,14,0,3,-2,1,-5,22}', '{6,48,2,10,75,4,0,35,3,12}', '{32,30,35,31,30,30,38,30,33,30}'),
    ('10000000-0000-4000-8000-000000000004', 'salma',    'Salma Adel',     'employee', 40, '08:00', '8.5 hours', 'Maadi Branch',
      '{-6,-3,-8,-2,-5,1,-4,-9,-3,-1}', '{3,5,0,62,2,8,90,4,1,55}', '{30,34,30,45,31,30,40,32,30,36}'),
    ('10000000-0000-4000-8000-000000000005', 'youssef',  'Youssef Tarek',  'employee', 40, '10:00', '8.5 hours', 'Nasr City Branch',
      '{18,2,31,-1,9,12,-3,27,4,16}', '{0,-12,5,3,-20,7,2,0,14,-5}', '{30,30,20,30,33,0,30,31,30,15}'),
    ('10000000-0000-4000-8000-000000000006', 'mariam',   'Mariam Fathy',   'employee', 30, '09:00', '6 hours', 'Cairo HQ',
      '{-2,0,-5,3,-1,-4,2,-6,0,-3}', '{4,2,31,0,3,1,5,0,42,2}', '{15,20,15,0,18,15,20,15,30,15}'),
    ('10000000-0000-4000-8000-000000000007', 'hassan',   'Hassan Mahmoud', 'employee', 40, '14:00', '8.5 hours', '6th October Warehouse',
      '{-10,-4,-6,8,-3,-5,-8,-2,-7,-4}', '{65,20,5,110,38,45,3,80,25,10}', '{30,40,32,45,30,35,30,45,31,30}'),
    ('10000000-0000-4000-8000-000000000008', 'nour',     'Nour El-Din Samir', 'employee', 40, '16:00', '8.5 hours', '6th October Warehouse',
      '{0,-3,6,-1,-4,2,41,-5,-2,0}', '{2,0,8,4,15,0,3,6,28,1}', '{30,31,30,35,30,30,32,30,40,30}');

  -- Accounts ---------------------------------------------------------------------------------------
  for person in select * from seed_people loop
    -- An existing account, also one with the same email, is left exactly as it is.
    continue when exists (
      select 1 from auth.users where id = person.id or email = person.key || '@timetracker.test'
    );

    -- Supabase Auth cannot read null in the token columns, so they are empty strings.
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', person.id, 'authenticated', 'authenticated',
      person.key || '@timetracker.test', extensions.crypt(c_password, extensions.gen_salt('bf', 10)), now(),
      '{"provider": "email", "providers": ["email"]}', jsonb_build_object('name', person.name),
      now() - interval '90 days', now(), '', '', '', ''
    );
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (
      person.id::text, person.id,
      jsonb_build_object('sub', person.id::text, 'email', person.key || '@timetracker.test', 'email_verified', true),
      'email', now(), now(), now()
    );
    -- The profile was just created by the sign-up trigger. Setting the role also writes it into the JWT.
    update public.profiles set role = person.role, weekly_target_hours = person.hours where id = person.id;
  end loop;

  -- Shifts, time entries and breaks ----------------------------------------------------------------
  for person in
    select p.*, row_number() over (order by p.id) as number
    from seed_people p
    where p.starts is not null and exists (select 1 from public.profiles where id = p.id)
  loop
    v_user := person.id;
    v_index := 0;

    for v_day in select day::date from generate_series(v_week - 14, v_week + 13, interval '1 day') day loop
      -- Friday and Saturday are the weekend, but the demo employee always has a shift today.
      continue when extract(dow from v_day) in (5, 6) and not (person.key = 'employee' and v_day = v_today);
      v_index := v_index + 1;
      v_start := (v_day + person.starts) at time zone c_tz;

      -- The demo employee has not clocked in today. Their shift starts at the current hour, ready to try.
      if person.key = 'employee' and v_day = v_today then
        v_start := date_trunc('hour', now());
      end if;
      v_end := v_start + person.length;

      -- Recorded time is never touched: a day with any time entry for this person stays as it is.
      continue when exists (
        select 1 from public.time_entries
        where user_id = v_user and (private.work_day(clock_in) = v_day or tstzrange(clock_in, clock_out) && tstzrange(v_start - interval '1 hour', v_end + interval '3 hours'))
      );

      -- The shift that an earlier run of this seed planned for the day, if any. It is reused unchanged, so a day
      -- that was still ahead last time gets its time entry now.
      v_shift := null;
      select id into v_shift from public.shifts
      where user_id = v_user and planned_start = v_start and planned_end = v_end
        and location = person.location and cancelled_at is null;

      if v_shift is null then
        -- Any other shift that day (planned or cancelled by a manager) means the day is not the seed's to fill.
        continue when exists (
          select 1 from public.shifts
          where user_id = v_user and (private.work_day(planned_start) = v_day or tstzrange(planned_start, planned_end) && tstzrange(v_start, v_end + interval '3 hours'))
        );
        insert into public.shifts (user_id, planned_start, planned_end, location)
        values (v_user, v_start, v_end, person.location) returning id into v_shift;
      end if;

      continue when person.key = 'employee' and v_day = v_today;
      continue when person.key = 'youssef' and v_index = 8; -- missed this shift

      v_late := person.late[1 + (v_index - 1) % 10];
      v_extra := person.extra[1 + (v_index - 1) % 10];
      v_break := person.pause[1 + (v_index - 1) % 10];
      v_in := v_start + make_interval(mins => v_late, secs => (v_index * 17 + person.number * 7) % 60);
      v_out := v_end + make_interval(mins => v_extra, secs => (v_index * 23 + person.number * 11) % 60);
      continue when v_in > now();

      v_status := case
        when v_day < v_week - 7 then 'approved'
        when v_day < v_week and (v_index + person.number) % 3 = 0 then 'approved'
        else 'pending'
      end;
      v_note := null;

      -- Two corrections, as a manager would leave them.
      if person.key = 'employee' and v_day = v_week - 4 then
        v_out := v_end + interval '30 minutes';
        v_status := 'corrected';
        v_note := 'Forgot to clock out. Time confirmed with the shift lead.';
      elsif person.key = 'youssef' and v_day = v_week - 7 then
        v_in := v_start;
        v_status := 'corrected';
        v_note := 'The entrance terminal was offline. Present at the start of the shift.';
      end if;

      insert into public.time_entries (user_id, shift_id, clock_in, clock_out, status, corrected_by, correction_note)
      values (
        v_user, v_shift, v_in, case when v_out <= now() then v_out end, v_status,
        case when v_note is not null then (select id from seed_people where key = 'manager') end, v_note
      )
      returning id into v_entry;

      v_break_at := v_in + person.length * 0.5;
      if v_break > 0 and v_break_at < now() then
        insert into public.breaks (time_entry_id, start_at, end_at)
        values (v_entry, v_break_at, case
          when v_break_at + make_interval(mins => v_break) <= now() then v_break_at + make_interval(mins => v_break)
        end);
      end if;
    end loop;
  end loop;
end $$;
