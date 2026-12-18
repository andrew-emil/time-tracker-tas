import type { SupabaseClient } from '@supabase/supabase-js';

export type UserRole = 'employee' | 'admin' | 'manager';

export type ShiftStatus = 'scheduled' | 'cancelled';

export type TimeEntryStatus = 'pending' | 'approved' | 'corrected';

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  weekly_target_hours: number;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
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
}

export interface BreakRule {
  id: string;
  min_work_minutes: number;
  required_break_minutes: number;
  created_at: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  weeklyTargetHours: number;
  avatarUrl: string | null;
  accessToken: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthenticatedUser;
    supabase: SupabaseClient;
  }
}
