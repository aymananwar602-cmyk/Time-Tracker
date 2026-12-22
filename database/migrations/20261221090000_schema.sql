-- Tables from the brief. Additions beyond the listed columns: shifts.cancelled_at (shifts can be
-- cancelled), profiles.avatar_path (avatars live in Storage) and created_at.

create extension if not exists btree_gist with schema extensions;

create type public.user_role as enum ('employee', 'manager', 'admin');
create type public.entry_status as enum ('pending', 'approved', 'corrected');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  role public.user_role not null default 'employee',
  weekly_target_hours numeric(4, 1) not null default 40 check (weekly_target_hours between 0 and 80),
  avatar_path text,
  created_at timestamptz not null default now()
);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  planned_start timestamptz not null,
  planned_end timestamptz not null,
  location text not null check (char_length(btrim(location)) between 2 and 80),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint shifts_end_after_start check (planned_end > planned_start),
  constraint shifts_max_length check (planned_end - planned_start <= interval '16 hours'),
  -- One person cannot be planned in two places at once.
  constraint shifts_no_overlap exclude using gist (
    user_id with =, tstzrange(planned_start, planned_end) with &&
  ) where (cancelled_at is null)
);

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  shift_id uuid references public.shifts (id) on delete set null,
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  status public.entry_status not null default 'pending',
  corrected_by uuid references public.profiles (id) on delete set null,
  correction_note text,
  created_at timestamptz not null default now(),
  constraint time_entries_out_after_in check (clock_out > clock_in),
  constraint time_entries_note_required check (
    status <> 'corrected' or char_length(btrim(correction_note)) >= 3
  ),
  -- An open entry has no end, so this also stops anyone from clocking in twice.
  constraint time_entries_no_overlap exclude using gist (
    user_id with =, tstzrange(clock_in, clock_out) with &&
  )
);

create table public.breaks (
  id uuid primary key default gen_random_uuid(),
  time_entry_id uuid not null references public.time_entries (id) on delete cascade,
  start_at timestamptz not null default now(),
  end_at timestamptz,
  constraint breaks_end_after_start check (end_at >= start_at),
  constraint breaks_no_overlap exclude using gist (
    time_entry_id with =, tstzrange(start_at, end_at) with &&
  )
);

create table public.break_rules (
  id uuid primary key default gen_random_uuid(),
  min_work_minutes integer not null unique check (min_work_minutes > 0),
  required_break_minutes integer not null check (required_break_minutes > 0)
);

insert into public.break_rules (min_work_minutes, required_break_minutes) values (360, 30), (540, 45);

create index shifts_start_idx on public.shifts (planned_start);
create index shifts_user_start_idx on public.shifts (user_id, planned_start);
create index time_entries_user_in_idx on public.time_entries (user_id, clock_in desc);
create index time_entries_in_idx on public.time_entries (clock_in desc);
create index time_entries_shift_idx on public.time_entries (shift_id);
create index time_entries_corrected_by_idx on public.time_entries (corrected_by);
create index time_entries_open_idx on public.time_entries (user_id) where clock_out is null;
create index breaks_entry_idx on public.breaks (time_entry_id, start_at);
