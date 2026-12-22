export interface Me {
  id: string;
  name: string;
  email: string;
  role: 'employee' | 'manager' | 'admin';
  weeklyTargetHours: number;
  avatarUrl: string | null;
  timezone: string;
}

export interface Shift {
  id: string;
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
  shiftId: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  location: string | null;
  workDate: string;
  clockIn: string;
  clockOut: string | null;
  status: 'pending' | 'approved' | 'corrected';
  correctionNote: string | null;
  breakMinutes: number;
  missingBreakMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
  lateMinutes: number;
  breaks: Break[];
}

export interface BreakRule {
  minWorkMinutes: number;
  requiredBreakMinutes: number;
}

export interface ClockState {
  serverTime: string;
  openEntry: TimeEntry | null;
  todayShifts: Shift[];
  todayEntries: TimeEntry[];
  breakRules: BreakRule[];
}

export interface EntryPage {
  items: TimeEntry[];
  page: number;
  pageSize: number;
  total: number;
}
