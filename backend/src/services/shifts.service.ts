import type { SupabaseClient } from '@supabase/supabase-js';
import { badRequest, conflict, internalError, notFound } from '../lib/errors.js';
import type {
  AdminShiftsQuery,
  CreateShiftInput,
  MyShiftsQuery,
  UpdateShiftInput,
} from '../schemas/shifts.schema.js';
import type { Profile, Shift } from '../types/database.js';

export interface ShiftWithEmployee extends Shift {
  employee?: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_url'> | null;
}

function normalizeStartBound(value: string): string {
  return value.length === 10 ? `${value}T00:00:00.000Z` : new Date(value).toISOString();
}

function normalizeEndBound(value: string): string {
  return value.length === 10 ? `${value}T23:59:59.999Z` : new Date(value).toISOString();
}

export const shiftsService = {
  async getMyShifts(
    supabase: SupabaseClient,
    userId: string,
    query: MyShiftsQuery
  ): Promise<Shift[]> {
    let builder = supabase
      .from('shifts')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'scheduled')
      .order('planned_start', { ascending: true });

    if (query.from) {
      builder = builder.gte('planned_start', normalizeStartBound(query.from));
    }
    if (query.to) {
      builder = builder.lte('planned_start', normalizeEndBound(query.to));
    }

    const { data, error } = await builder;
    if (error) {
      throw internalError(`Failed to fetch shifts: ${error.message}`);
    }

    return (data ?? []) as Shift[];
  },

  async listAllShifts(
    supabase: SupabaseClient,
    query: AdminShiftsQuery
  ): Promise<ShiftWithEmployee[]> {
    let builder = supabase
      .from('shifts')
      .select(
        '*, employee:profiles!shifts_user_id_fkey(id, name, email, avatar_url)'
      )
      .order('planned_start', { ascending: true });

    if (!query.includeCancelled) {
      builder = builder.eq('status', 'scheduled');
    }

    if (query.userId) {
      builder = builder.eq('user_id', query.userId);
    }

    if (query.weekStart) {
      const start = new Date(normalizeStartBound(query.weekStart));
      const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
      builder = builder
        .gte('planned_start', start.toISOString())
        .lt('planned_start', end.toISOString());
    } else {
      if (query.from) {
        builder = builder.gte('planned_start', normalizeStartBound(query.from));
      }
      if (query.to) {
        builder = builder.lte('planned_start', normalizeEndBound(query.to));
      }
    }

    const { data, error } = await builder;
    if (error) {
      throw internalError(`Failed to fetch shifts: ${error.message}`);
    }

    return (data ?? []) as ShiftWithEmployee[];
  },

  async createShift(supabase: SupabaseClient, input: CreateShiftInput): Promise<Shift> {
    const { data: employee, error: empErr } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', input.userId)
      .maybeSingle<{ id: string }>();

    if (empErr) {
      throw internalError(`Failed to verify employee: ${empErr.message}`);
    }
    if (!employee) {
      throw notFound('Employee profile not found');
    }

    // Check overlapping scheduled shifts for this user
    const { data: overlapping, error: overlapErr } = await supabase
      .from('shifts')
      .select('id')
      .eq('user_id', input.userId)
      .eq('status', 'scheduled')
      .lt('planned_start', input.plannedEnd)
      .gt('planned_end', input.plannedStart)
      .limit(1);

    if (overlapErr) {
      throw internalError(`Failed to check overlapping shifts: ${overlapErr.message}`);
    }
    if (overlapping && overlapping.length > 0) {
      throw conflict('Employee already has a scheduled shift overlapping this time range');
    }

    const { data, error } = await supabase
      .from('shifts')
      .insert({
        user_id: input.userId,
        planned_start: input.plannedStart,
        planned_end: input.plannedEnd,
        location: input.location,
        status: 'scheduled',
      })
      .select('*')
      .single<Shift>();

    if (error || !data) {
      throw internalError(`Failed to create shift: ${error?.message ?? 'unknown error'}`);
    }

    return data;
  },

  async updateShift(
    supabase: SupabaseClient,
    shiftId: string,
    input: UpdateShiftInput
  ): Promise<Shift> {
    const { data: existing, error: fetchErr } = await supabase
      .from('shifts')
      .select('*')
      .eq('id', shiftId)
      .maybeSingle<Shift>();

    if (fetchErr) {
      throw internalError(`Failed to load shift: ${fetchErr.message}`);
    }
    if (!existing) {
      throw notFound('Shift not found');
    }

    const nextStart = input.plannedStart ?? existing.planned_start;
    const nextEnd = input.plannedEnd ?? existing.planned_end;

    if (Date.parse(nextEnd) <= Date.parse(nextStart)) {
      throw badRequest('plannedEnd must be after plannedStart');
    }

    const updatePayload: Partial<Pick<Shift, 'planned_start' | 'planned_end' | 'location' | 'status'>> =
      {};
    if (input.plannedStart !== undefined) updatePayload.planned_start = input.plannedStart;
    if (input.plannedEnd !== undefined) updatePayload.planned_end = input.plannedEnd;
    if (input.location !== undefined) updatePayload.location = input.location;
    if (input.status !== undefined) updatePayload.status = input.status;

    const { data, error } = await supabase
      .from('shifts')
      .update(updatePayload)
      .eq('id', shiftId)
      .select('*')
      .single<Shift>();

    if (error || !data) {
      throw internalError(`Failed to update shift: ${error?.message ?? 'unknown error'}`);
    }

    return data;
  },
};

export type ShiftsService = typeof shiftsService;
