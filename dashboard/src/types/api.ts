export type UserRole = 'employee' | 'admin' | 'manager';

export type ShiftStatus = 'scheduled' | 'cancelled';

export type TimeEntryStatus = 'pending' | 'approved' | 'corrected';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  weeklyTargetHours: number;
  avatarUrl: string | null;
}

export interface BreakRule {
  id: string;
  min_work_minutes: number;
  required_break_minutes: number;
  created_at: string;
}

export interface Shift {
  id: string;
  user_id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  status: ShiftStatus;
  created_at: string;
  updated_at: string;
}

export interface ShiftEmployeeRef {
  id: string;
  name: string;
  email: string;
  avatar_url: string | null;
}

export interface ShiftWithEmployee extends Shift {
  employee?: ShiftEmployeeRef | null;
}

export interface Break {
  id: string;
  time_entry_id: string;
  start_at: string;
  end_at: string | null;
  created_at: string;
}

export interface TimeEntryEmployeeRef {
  id: string;
  name: string;
  email: string;
  avatar_url: string | null;
  weekly_target_hours: number;
}

export interface TimeEntryShiftRef {
  id: string;
  planned_start: string;
  planned_end: string;
  location: string;
  status: ShiftStatus;
}

export interface TimeEntry {
  id: string;
  user_id: string;
  shift_id: string | null;
  clock_in: string;
  clock_out: string | null;
  status: TimeEntryStatus;
  corrected_by: string | null;
  correction_note: string | null;
  taken_break_minutes: number;
  required_break_minutes: number;
  break_rule_met: boolean | null;
  net_work_minutes: number | null;
  late_minutes: number;
  created_at: string;
  updated_at: string;
  breaks: Break[];
  shift: TimeEntryShiftRef | null;
  employee?: TimeEntryEmployeeRef | null;
  overtimeMinutes: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface PeriodBucketSummary {
  label: string;
  startDate: string;
  endDate: string;
  totalHours: number;
  overtimeHours: number;
  lateArrivals: number;
  entryCount: number;
}

export interface EmployeeSummary {
  userId: string;
  name: string;
  email: string;
  weeklyTargetHours: number;
  totalHours: number;
  overtimeHours: number;
  lateArrivals: number;
  entryCount: number;
}

export interface ReportSummaryResponse {
  period: 'day' | 'week' | 'month';
  range: {
    from: string;
    to: string;
  };
  kpis: {
    clockedInNow: number;
    totalHours: number;
    overtimeHours: number;
    lateArrivalsCount: number;
    lateArrivalsToday: number;
  };
  byPeriod: PeriodBucketSummary[];
  byEmployee: EmployeeSummary[];
}

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string;
}
