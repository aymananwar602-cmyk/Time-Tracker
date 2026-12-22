# Database

Supabase: PostgreSQL, Auth, Storage and Realtime.

| File | What it does |
| --- | --- |
| `migrations/…_schema.sql` | Tables, constraints and indexes |
| `migrations/…_calculations.sql` | Break rules, overtime, late arrivals, and the views that everything reads |
| `migrations/…_time_clock.sql` | Clocking, breaks, corrections, approvals and the report |
| `migrations/…_security.sql` | Roles, privileges, row level security, Storage buckets and Realtime |
| `migrations/…_hardening.sql` | No self-approval, worked shifts keep their employee, photos only from your own folder |
| `seed.sql` | Demo accounts with two full weeks of shifts and entries. Additive and safe to run again |
| `qa-accounts.sql` | Accounts for the automated tests. Running `seed.sql` again leaves them alone |
| `hosted.json` | Address and public key of the demo project |

## Use your own project

1. Create a project on [supabase.com](https://supabase.com).
2. In the **SQL Editor**, run the five migrations in order, then `seed.sql` and `qa-accounts.sql`.
3. Put the project URL and the **publishable** key (Project Settings > API keys) into `backend/.env` and
   `dashboard/.env`.
4. Under **Authentication > URL Configuration**, add `http://localhost:5174/**` and
   `http://<your computer's address>:5174/**` to the redirect URLs. Password reset links need this.

New accounts have to confirm their email first, which is Supabase's default. To let people in right after they
register, turn off **Confirm email** under Authentication > Sign In / Providers. The app supports both.

The app refreshes its session a minute before the JWT expires, so people stay signed in. They are signed out
only when the refresh token is refused, for example after a password change.

Recommended under **Authentication > Providers > Email**: turn on **Leaked password protection**
(Pro plan), so passwords that appear in known data breaches are refused.

## Demo data

`seed.sql` creates 1 admin, 1 manager and 6 employees, all with the password `TimeTracker-2026` (stored only as a
bcrypt hash by Supabase Auth). The dates are relative to the day you run it, with weeks from Sunday to Saturday
and Friday and Saturday off:

| Period | What is in it |
| --- | --- |
| The **two full weeks before the current one** | Shifts Sunday to Thursday for every employee, the matching time entries (all clocked out) with breaks, late arrivals, overtime, a skipped break that is partly deducted, one missed shift and two manager corrections. The older week is approved, the newer one partly approved. |
| The current week, up to now | The same, for days that have started. The demo employee has a shift starting at the current hour and has not clocked in yet, ready to try. |
| Next week | Planned shifts only |

Late arrivals and overtime are not stored. The view in `…_calculations.sql` works them out from the shifts and
entries, so the dashboard, reports and CSV all show them.

**The data currently in the hosted demo project** was seeded on 21 December 2026, so the two full weeks are
**6 to 19 December 2026** (shifts until 2 January 2027). Examples you can find in the dashboard (Time entries, or
Reports for 6–19 December):

- Late: Nour El-Din Samir on 14 December, planned 16:00, clocked in 16:41, 41 minutes late.
- Overtime: Hassan Mahmoud on 9 December, planned 14:00–22:30, worked 14:08–00:20 with a 45 minute break:
  9 h 26 min against 8 h planned, 1 h 26 min overtime (and 8 minutes late).
- Missing break: Salma Adel on 14 December, a 40 minute break where 45 were required: 5 minutes deducted.

### Refresh the demo safely

Run `seed.sql` again in the SQL Editor whenever you want the demo to reach today. It is additive and safe to repeat:

- Existing accounts are never changed: not their password, name, role or photo. Missing demo accounts are created.
- A day is filled in only for a person who has no shift and no time entry that day yet. Time that was recorded,
  corrected or approved stays as it is, and other people's data is never touched.
- It deletes nothing and contains no `DELETE`, `DROP` or `TRUNCATE`.

Running it again on the same day changes nothing. Running it a week later adds the days since then (and the new
next week), so the two most recent full weeks are always filled.

## Roles

Everyone who registers is an employee. To make someone a manager, run this in the SQL Editor. The person gets the
new role at the next sign-in:

```sql
update public.profiles set role = 'manager'
where id = (select id from auth.users where email = 'person@example.com');
```

## Access rules

| Table | Employees | Managers and admins |
| --- | --- | --- |
| `profiles` | Read their own, change name and photo | Read all |
| `shifts` | Read their own | Read, plan, change and cancel all |
| `time_entries`, `breaks` | Read their own | Read all |
| `break_rules` | Read | Read |

Nobody has write access to `time_entries` or `breaks`. Those change only through the functions in
`…_time_clock.sql`, which check the role and use the server's time. Supabase's security advisor lists these six
functions as "executable by signed-in users". That is on purpose.

Added to the columns in the brief: `shifts.cancelled_at`, `profiles.avatar_path` and `created_at`.
