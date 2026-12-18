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

export interface AuthSessionResponse {
  token: string;
  refreshToken: string;
  expiresAt: number | null;
  user: UserProfile;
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

export interface Break {
  id: string;
  time_entry_id: string;
  start_at: string;
  end_at: string | null;
  created_at: string;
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
  shift: Pick<Shift, 'id' | 'planned_start' | 'planned_end' | 'location' | 'status'> | null;
  overtimeMinutes: number;
}

export interface ClockOutResponse {
  entry: TimeEntry;
  breakSummary: {
    requiredBreakMinutes: number;
    breakRuleMet: boolean;
    warning: string | null;
    takenBreakMinutes: number;
    netWorkMinutes: number;
  };
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string;
}
