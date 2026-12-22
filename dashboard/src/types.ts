export type Role = 'employee' | 'manager' | 'admin';
export type EntryStatus = 'pending' | 'approved' | 'corrected';
export type Period = 'day' | 'week' | 'month';

export interface Employee {
  id: string;
  name: string;
  role: Role;
  weeklyTargetHours: number;
  avatarUrl: string | null;
}

export interface Me extends Employee {
  email: string;
  timezone: string;
}

export interface Shift {
  id: string;
  userId: string;
  employeeName: string;
  avatarUrl: string | null;
  workDate: string;
  plannedStart: string;
  plannedEnd: string;
  plannedMinutes: number;
  location: string;
  cancelledAt: string | null;
}

export interface Break {
  id: string;
  startAt: string;
  endAt: string | null;
}

export interface TimeEntry {
  id: string;
  userId: string;
  employeeName: string;
  avatarUrl: string | null;
  shiftId: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  location: string | null;
  workDate: string;
  clockIn: string;
  clockOut: string | null;
  status: EntryStatus;
  correctedByName: string | null;
  correctionNote: string | null;
  breakMinutes: number;
  missingBreakMinutes: number;
  workedMinutes: number;
  targetMinutes: number;
  overtimeMinutes: number;
  lateMinutes: number;
  breaks: Break[];
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface Totals {
  workedMinutes: number;
  plannedMinutes: number;
  breakMinutes: number;
  overtimeMinutes: number;
  lateArrivals: number;
  lateMinutes: number;
  entries: number;
  pendingEntries: number;
}

export interface Report {
  from: string;
  to: string;
  period: Period;
  totals: Totals;
  periods: (Totals & { periodStart: string })[];
  employees: (Totals & { userId: string; employeeName: string; avatarUrl: string | null })[];
}

export interface DashboardSummary {
  today: string;
  kpis: {
    clockedInNow: number;
    onBreakNow: number;
    weekWorkedMinutes: number;
    weekPlannedMinutes: number;
    weekOvertimeMinutes: number;
    lateToday: number;
    pendingApprovals: number;
  };
  trend: { day: string; workedMinutes: number; overtimeMinutes: number }[];
  shifts: Shift[];
  entries: TimeEntry[];
}

export interface SavedExport {
  name: string;
  createdAt: string;
  url: string;
}
