-- Hours, overtime and late arrivals are calculated here and nowhere else, and never stored.
-- A corrected entry is therefore right everywhere at once: app, dashboard, reports and CSV.

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

/* One place for the company's settings. */
create function public.app_timezone() returns text
language sql immutable set search_path = '' as $$ select 'Africa/Cairo' $$;

create function private.late_grace() returns interval
language sql immutable set search_path = '' as $$ select interval '5 minutes' $$;

/* Weeks run Sunday to Saturday, as in Egypt. */
create function private.period_start(p_day date, p_period text) returns date
language sql immutable set search_path = '' as $$
  select case p_period
    when 'week' then p_day - extract(dow from p_day)::int
    when 'month' then date_trunc('month', p_day)::date
    else p_day
  end
$$;

create function private.work_day(p_at timestamptz) returns date
language sql stable set search_path = '' as $$
  select (p_at at time zone public.app_timezone())::date
$$;

create function private.minutes_between(p_from timestamptz, p_to timestamptz) returns integer
language sql immutable set search_path = '' as $$
  select greatest(floor(extract(epoch from p_to - p_from) / 60), 0)::int
$$;

/* The break that the rules ask for after this many minutes of work. */
create function private.required_break(p_work_minutes integer) returns integer
language sql stable set search_path = '' as $$
  select coalesce(max(required_break_minutes), 0) from public.break_rules where min_work_minutes < p_work_minutes
$$;

/*
 * Break time to take off when someone skipped (part of) a required break. Only time beyond the
 * limit is taken: 6 h 10 min without a break counts as 6 h, not as 5 h 40 min.
 */
create function private.missing_break(p_work_minutes integer, p_break_minutes integer) returns integer
language sql stable set search_path = '' as $$
  select coalesce(max(least(required_break_minutes - p_break_minutes, p_work_minutes - min_work_minutes)), 0)
  from public.break_rules
  where min_work_minutes < p_work_minutes and required_break_minutes > p_break_minutes
$$;

create view public.shift_details with (security_invoker = true) as
select
  s.id, s.user_id, p.name as employee_name, p.avatar_path,
  s.planned_start, s.planned_end, s.location, s.cancelled_at,
  private.work_day(s.planned_start) as work_date,
  gross.minutes - private.required_break(gross.minutes) as planned_minutes
from public.shifts s
join public.profiles p on p.id = s.user_id
cross join lateral (select private.minutes_between(s.planned_start, s.planned_end) as minutes) gross;

create view public.time_entry_details with (security_invoker = true) as
with entry as (
  select
    e.id, e.user_id, e.shift_id, e.clock_in, e.clock_out, e.status, e.corrected_by, e.correction_note,
    p.name as employee_name, p.avatar_path, p.weekly_target_hours,
    c.name as corrected_by_name,
    s.planned_start, s.planned_end, s.location,
    private.work_day(e.clock_in) as work_date,
    b.minutes as break_minutes,
    private.minutes_between(e.clock_in, coalesce(e.clock_out, now())) - b.minutes as raw_minutes
  from public.time_entries e
  join public.profiles p on p.id = e.user_id
  left join public.profiles c on c.id = e.corrected_by
  left join public.shifts s on s.id = e.shift_id
  cross join lateral (
    -- Breaks are cut to the entry, so moving a clock time keeps the sum right.
    select coalesce(sum(private.minutes_between(
      greatest(k.start_at, e.clock_in),
      least(coalesce(k.end_at, now()), coalesce(e.clock_out, now()))
    )), 0)::int as minutes
    from public.breaks k where k.time_entry_id = e.id
  ) b
),
counted as (
  select entry.*, private.missing_break(raw_minutes, break_minutes) as missing_break_minutes
  from entry
),
daily as (
  select
    counted.*,
    raw_minutes - missing_break_minutes as worked_minutes,
    sum(raw_minutes - missing_break_minutes)
      over (partition by user_id, work_date order by clock_in rows unbounded preceding)::int as day_minutes,
    -- The day's target is the planned shift. Without one it is a fifth of the weekly hours.
    coalesce(
      (select sum(d.planned_minutes)::int from public.shift_details d
       where d.user_id = counted.user_id and d.work_date = counted.work_date and d.cancelled_at is null),
      round(weekly_target_hours * 12)::int
    ) as target_minutes
  from counted
)
select
  id, user_id, employee_name, avatar_path, shift_id, planned_start, planned_end, location, work_date,
  clock_in, clock_out, status, corrected_by, corrected_by_name, correction_note,
  break_minutes, missing_break_minutes, worked_minutes, target_minutes,
  -- Two entries on one day share its overtime: each gets the part that it added.
  greatest(day_minutes - target_minutes, 0) - greatest(day_minutes - worked_minutes - target_minutes, 0)
    as overtime_minutes,
  case
    when clock_in > planned_start + private.late_grace()
      and not exists (
        select 1 from public.time_entries earlier
        where earlier.shift_id = daily.shift_id and earlier.clock_in < daily.clock_in
      )
    then private.minutes_between(planned_start, clock_in)
    else 0
  end as late_minutes
from daily;

create function public.app_context() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'timezone', public.app_timezone(),
    'today', private.work_day(now()),
    'weekStart', private.period_start(private.work_day(now()), 'week'),
    'now', now()
  )
$$;
