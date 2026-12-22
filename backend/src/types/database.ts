/** Mirrors /database/migrations. The views never return null where the types below do not say so. */
export type UserRole = 'employee' | 'manager' | 'admin';
export type EntryStatus = 'pending' | 'approved' | 'corrected';
export type Period = 'day' | 'week' | 'month';

type Profile = {
  id: string;
  name: string;
  role: UserRole;
  weekly_target_hours: number;
  avatar_path: string | null;
  created_at: string;
};

type Shift = {
  id: string;
  user_id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  cancelled_at: string | null;
  created_at: string;
};

type Break = { id: string; time_entry_id: string; start_at: string; end_at: string | null };
type BreakRule = { id: string; min_work_minutes: number; required_break_minutes: number };

type ShiftDetails = Omit<Shift, 'created_at'> & {
  employee_name: string;
  avatar_path: string | null;
  work_date: string;
  planned_minutes: number;
};

type TimeEntryDetails = {
  id: string;
  user_id: string;
  employee_name: string;
  avatar_path: string | null;
  shift_id: string | null;
  planned_start: string | null;
  planned_end: string | null;
  location: string | null;
  work_date: string;
  clock_in: string;
  clock_out: string | null;
  status: EntryStatus;
  corrected_by: string | null;
  corrected_by_name: string | null;
  correction_note: string | null;
  break_minutes: number;
  missing_break_minutes: number;
  worked_minutes: number;
  target_minutes: number;
  overtime_minutes: number;
  late_minutes: number;
};

export type ReportRow = {
  periodStart: string;
  userId: string;
  employeeName: string;
  avatarPath: string | null;
  entries: number;
  pendingEntries: number;
  workedMinutes: number;
  plannedMinutes: number;
  breakMinutes: number;
  overtimeMinutes: number;
  lateArrivals: number;
  lateMinutes: number;
};

type Table<Row, Insert = never, Update = never> = { Row: Row; Insert: Insert; Update: Update; Relationships: [] };
type View<Row> = { Row: Row; Relationships: [] };

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, never, { name?: string; avatar_path?: string | null }>;
      shifts: Table<
        Shift,
        Pick<Shift, 'user_id' | 'planned_start' | 'planned_end' | 'location'>,
        Partial<Pick<Shift, 'user_id' | 'planned_start' | 'planned_end' | 'location' | 'cancelled_at'>>
      >;
      breaks: Table<Break>;
      break_rules: Table<BreakRule>;
    };
    Views: {
      shift_details: View<ShiftDetails>;
      time_entry_details: View<TimeEntryDetails>;
    };
    Functions: {
      app_context: { Args: never; Returns: { timezone: string; today: string; weekStart: string; now: string } };
      clock_in: { Args: never; Returns: string };
      clock_out: { Args: never; Returns: string };
      start_break: { Args: { p_entry: string }; Returns: string };
      end_break: { Args: { p_break: string }; Returns: string };
      correct_time_entry: {
        Args: { p_entry: string; p_clock_in: string; p_clock_out: string; p_note: string };
        Returns: string;
      };
      approve_time_entry: { Args: { p_entry: string }; Returns: string };
      report_summary: {
        Args: { p_from: string; p_to: string; p_period: Period; p_user?: string };
        Returns: ReportRow[];
      };
    };
    Enums: { user_role: UserRole; entry_status: EntryStatus };
    CompositeTypes: Record<never, never>;
  };
};
