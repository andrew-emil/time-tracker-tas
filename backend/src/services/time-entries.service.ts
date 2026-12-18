import type { SupabaseClient } from '@supabase/supabase-js';
import { badRequest, conflict, internalError, notFound } from '../lib/errors.js';
import {
  calculateDailyOvertimeMinutes,
  calculateLateMinutes,
  calculateTakenBreakMinutes,
  evaluateBreakRules,
  minutesBetween,
  type BreakEvaluationResult,
} from '../lib/time-calc.js';
import type {
  AdminEntriesQuery,
  CorrectTimeEntryInput,
  MyEntriesQuery,
} from '../schemas/time-entries.schema.js';
import type { Break, BreakRule, Profile, Shift, TimeEntry } from '../types/database.js';

export interface EnrichedTimeEntry extends TimeEntry {
  breaks: Break[];
  shift: Pick<Shift, 'id' | 'planned_start' | 'planned_end' | 'location' | 'status'> | null;
  employee?: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_url' | 'weekly_target_hours'> | null;
  overtimeMinutes: number;
}

export interface PaginatedEntriesResult {
  data: EnrichedTimeEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ClockOutResult {
  entry: EnrichedTimeEntry;
  breakSummary: BreakEvaluationResult & {
    takenBreakMinutes: number;
    netWorkMinutes: number;
  };
}

function normalizeStartBound(value: string): string {
  return value.length === 10 ? `${value}T00:00:00.000Z` : new Date(value).toISOString();
}

function normalizeEndBound(value: string): string {
  return value.length === 10 ? `${value}T23:59:59.999Z` : new Date(value).toISOString();
}

function enrichEntry(
  row: TimeEntry & {
    breaks?: Break[] | null;
    shift?: Pick<Shift, 'id' | 'planned_start' | 'planned_end' | 'location' | 'status'> | null;
    employee?: Pick<Profile, 'id' | 'name' | 'email' | 'avatar_url' | 'weekly_target_hours'> | null;
  }
): EnrichedTimeEntry {
  const breaks = (row.breaks ?? []).slice().sort((a, b) => a.start_at.localeCompare(b.start_at));
  const plannedMinutes =
    row.shift ? minutesBetween(row.shift.planned_start, row.shift.planned_end) : null;
  const overtimeMinutes =
    row.net_work_minutes !== null
      ? calculateDailyOvertimeMinutes(row.net_work_minutes, plannedMinutes)
      : 0;

  return {
    id: row.id,
    user_id: row.user_id,
    shift_id: row.shift_id,
    clock_in: row.clock_in,
    clock_out: row.clock_out,
    status: row.status,
    corrected_by: row.corrected_by,
    correction_note: row.correction_note,
    taken_break_minutes: row.taken_break_minutes,
    required_break_minutes: row.required_break_minutes,
    break_rule_met: row.break_rule_met,
    net_work_minutes: row.net_work_minutes,
    late_minutes: row.late_minutes,
    created_at: row.created_at,
    updated_at: row.updated_at,
    breaks,
    shift: row.shift ?? null,
    ...(row.employee !== undefined ? { employee: row.employee } : {}),
    overtimeMinutes,
  };
}

async function findTodaysShift(
  supabase: SupabaseClient,
  userId: string,
  now: Date
): Promise<Shift | null> {
  const dayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const { data: shifts, error } = await supabase
    .from('shifts')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'scheduled')
    .gte('planned_start', dayStart.toISOString())
    .lt('planned_start', dayEnd.toISOString())
    .order('planned_start', { ascending: true });

  if (error || !shifts || shifts.length === 0) {
    return null;
  }

  const typed = shifts as Shift[];
  // Pick the shift whose planned_start is closest to now
  let closest = typed[0]!;
  let minDiff = Math.abs(Date.parse(closest.planned_start) - now.getTime());
  for (const s of typed.slice(1)) {
    const diff = Math.abs(Date.parse(s.planned_start) - now.getTime());
    if (diff < minDiff) {
      closest = s;
      minDiff = diff;
    }
  }
  return closest;
}

export const timeEntriesService = {
  async clockIn(supabase: SupabaseClient, userId: string): Promise<EnrichedTimeEntry> {
    const { data: openEntry, error: openErr } = await supabase
      .from('time_entries')
      .select('id')
      .eq('user_id', userId)
      .is('clock_out', null)
      .maybeSingle<{ id: string }>();

    if (openErr) {
      throw internalError(`Failed to check active clock-in: ${openErr.message}`);
    }
    if (openEntry) {
      throw conflict('You are already clocked in. Clock out before starting a new entry.');
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const todaysShift = await findTodaysShift(supabase, userId, now);
    const lateMinutes = calculateLateMinutes(nowIso, todaysShift?.planned_start);

    const { data: inserted, error: insertErr } = await supabase
      .from('time_entries')
      .insert({
        user_id: userId,
        shift_id: todaysShift?.id ?? null,
        clock_in: nowIso,
        status: 'pending',
        late_minutes: lateMinutes,
      })
      .select('*, breaks(*), shift:shifts(id, planned_start, planned_end, location, status)')
      .single();

    if (insertErr || !inserted) {
      if (insertErr?.code === '23505') {
        throw conflict('You are already clocked in.');
      }
      throw internalError(`Failed to clock in: ${insertErr?.message ?? 'unknown error'}`);
    }

    return enrichEntry(inserted);
  },

  async clockOut(supabase: SupabaseClient, userId: string): Promise<ClockOutResult> {
    const { data: openEntry, error: openErr } = await supabase
      .from('time_entries')
      .select('*, breaks(*), shift:shifts(id, planned_start, planned_end, location, status)')
      .eq('user_id', userId)
      .is('clock_out', null)
      .maybeSingle();

    if (openErr) {
      throw internalError(`Failed to locate open time entry: ${openErr.message}`);
    }
    if (!openEntry) {
      throw badRequest('No active clock-in entry found to clock out');
    }

    const nowIso = new Date().toISOString();

    // Auto-close any running break
    const existingBreaks = (openEntry.breaks ?? []) as Break[];
    const runningBreak = existingBreaks.find((b) => b.end_at === null);
    if (runningBreak) {
      const { error: closeBreakErr } = await supabase
        .from('breaks')
        .update({ end_at: nowIso })
        .eq('id', runningBreak.id);

      if (closeBreakErr) {
        throw internalError(`Failed to close active break: ${closeBreakErr.message}`);
      }
      runningBreak.end_at = nowIso;
    }

    const { data: rulesData, error: rulesErr } = await supabase
      .from('break_rules')
      .select('*')
      .order('min_work_minutes', { ascending: true });

    if (rulesErr) {
      throw internalError(`Failed to load break rules: ${rulesErr.message}`);
    }

    const grossMinutes = minutesBetween(openEntry.clock_in as string, nowIso);
    const takenBreakMinutes = calculateTakenBreakMinutes(existingBreaks, nowIso);
    const netWorkMinutes = Math.max(0, grossMinutes - takenBreakMinutes);
    const breakEval = evaluateBreakRules(
      grossMinutes,
      takenBreakMinutes,
      (rulesData ?? []) as BreakRule[]
    );

    const { data: updated, error: updateErr } = await supabase
      .from('time_entries')
      .update({
        clock_out: nowIso,
        taken_break_minutes: takenBreakMinutes,
        required_break_minutes: breakEval.requiredBreakMinutes,
        break_rule_met: breakEval.breakRuleMet,
        net_work_minutes: netWorkMinutes,
      })
      .eq('id', openEntry.id as string)
      .select('*, breaks(*), shift:shifts(id, planned_start, planned_end, location, status)')
      .single();

    if (updateErr || !updated) {
      throw internalError(`Failed to clock out: ${updateErr?.message ?? 'unknown error'}`);
    }

    return {
      entry: enrichEntry(updated),
      breakSummary: {
        ...breakEval,
        takenBreakMinutes,
        netWorkMinutes,
      },
    };
  },

  async startBreak(
    supabase: SupabaseClient,
    userId: string,
    timeEntryId: string
  ): Promise<Break> {
    const { data: entry, error: entryErr } = await supabase
      .from('time_entries')
      .select('id, user_id, clock_out')
      .eq('id', timeEntryId)
      .maybeSingle<Pick<TimeEntry, 'id' | 'user_id' | 'clock_out'>>();

    if (entryErr) {
      throw internalError(`Failed to load time entry: ${entryErr.message}`);
    }
    if (!entry || entry.user_id !== userId) {
      throw notFound('Time entry not found');
    }
    if (entry.clock_out !== null) {
      throw badRequest('Cannot start a break on a closed time entry');
    }

    const { data: activeBreak, error: activeErr } = await supabase
      .from('breaks')
      .select('id')
      .eq('time_entry_id', timeEntryId)
      .is('end_at', null)
      .maybeSingle<{ id: string }>();

    if (activeErr) {
      throw internalError(`Failed to check active break: ${activeErr.message}`);
    }
    if (activeBreak) {
      throw conflict('A break is already running for this time entry');
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('breaks')
      .insert({
        time_entry_id: timeEntryId,
        start_at: new Date().toISOString(),
      })
      .select('*')
      .single<Break>();

    if (insertErr || !inserted) {
      if (insertErr?.code === '23505') {
        throw conflict('A break is already running for this time entry');
      }
      throw internalError(`Failed to start break: ${insertErr?.message ?? 'unknown error'}`);
    }

    return inserted;
  },

  async endBreak(
    supabase: SupabaseClient,
    userId: string,
    breakId: string
  ): Promise<{ break: Break; durationMinutes: number }> {
    const { data: existingBreak, error: fetchErr } = await supabase
      .from('breaks')
      .select('*, time_entry:time_entries!inner(id, user_id, clock_out)')
      .eq('id', breakId)
      .maybeSingle<Break & { time_entry: Pick<TimeEntry, 'id' | 'user_id' | 'clock_out'> }>();

    if (fetchErr) {
      throw internalError(`Failed to load break: ${fetchErr.message}`);
    }
    if (!existingBreak || existingBreak.time_entry.user_id !== userId) {
      throw notFound('Break not found');
    }
    if (existingBreak.end_at !== null) {
      throw badRequest('This break has already ended');
    }

    const endAt = new Date().toISOString();
    const { data: updated, error: updateErr } = await supabase
      .from('breaks')
      .update({ end_at: endAt })
      .eq('id', breakId)
      .select('*')
      .single<Break>();

    if (updateErr || !updated) {
      throw internalError(`Failed to end break: ${updateErr?.message ?? 'unknown error'}`);
    }

    return {
      break: updated,
      durationMinutes: minutesBetween(updated.start_at, endAt),
    };
  },

  async getMyEntries(
    supabase: SupabaseClient,
    userId: string,
    query: MyEntriesQuery
  ): Promise<PaginatedEntriesResult> {
    const fromIndex = (query.page - 1) * query.limit;
    const toIndex = fromIndex + query.limit - 1;

    let builder = supabase
      .from('time_entries')
      .select('*, breaks(*), shift:shifts(id, planned_start, planned_end, location, status)', {
        count: 'exact',
      })
      .eq('user_id', userId)
      .order('clock_in', { ascending: false })
      .range(fromIndex, toIndex);

    if (query.from) {
      builder = builder.gte('clock_in', normalizeStartBound(query.from));
    }
    if (query.to) {
      builder = builder.lte('clock_in', normalizeEndBound(query.to));
    }

    const { data, count, error } = await builder;
    if (error) {
      throw internalError(`Failed to load time entries: ${error.message}`);
    }

    const total = count ?? 0;
    return {
      data: (data ?? []).map(enrichEntry),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  },

  async listAllEntries(
    supabase: SupabaseClient,
    query: AdminEntriesQuery
  ): Promise<PaginatedEntriesResult> {
    const fromIndex = (query.page - 1) * query.limit;
    const toIndex = fromIndex + query.limit - 1;

    let builder = supabase
      .from('time_entries')
      .select(
        '*, breaks(*), shift:shifts(id, planned_start, planned_end, location, status), employee:profiles!time_entries_user_id_fkey(id, name, email, avatar_url, weekly_target_hours)',
        { count: 'exact' }
      )
      .order('clock_in', { ascending: false })
      .range(fromIndex, toIndex);

    if (query.userId) {
      builder = builder.eq('user_id', query.userId);
    }
    if (query.status) {
      builder = builder.eq('status', query.status);
    }
    if (query.date) {
      builder = builder
        .gte('clock_in', `${query.date}T00:00:00.000Z`)
        .lte('clock_in', `${query.date}T23:59:59.999Z`);
    } else {
      if (query.from) {
        builder = builder.gte('clock_in', normalizeStartBound(query.from));
      }
      if (query.to) {
        builder = builder.lte('clock_in', normalizeEndBound(query.to));
      }
    }

    const { data, count, error } = await builder;
    if (error) {
      throw internalError(`Failed to load time entries: ${error.message}`);
    }

    const total = count ?? 0;
    return {
      data: (data ?? []).map(enrichEntry),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  },

  async correctEntry(
    supabase: SupabaseClient,
    adminUserId: string,
    entryId: string,
    input: CorrectTimeEntryInput
  ): Promise<EnrichedTimeEntry> {
    const { data: existing, error: fetchErr } = await supabase
      .from('time_entries')
      .select('*, breaks(*), shift:shifts(id, planned_start, planned_end, location, status)')
      .eq('id', entryId)
      .maybeSingle();

    if (fetchErr) {
      throw internalError(`Failed to load time entry: ${fetchErr.message}`);
    }
    if (!existing) {
      throw notFound('Time entry not found');
    }

    const nextClockIn = input.clockIn ?? (existing.clock_in as string);
    const nextClockOut = input.clockOut ?? (existing.clock_out as string | null);

    if (nextClockOut && Date.parse(nextClockOut) <= Date.parse(nextClockIn)) {
      throw badRequest('clockOut must be after clockIn');
    }

    const shift = existing.shift as Pick<
      Shift,
      'id' | 'planned_start' | 'planned_end' | 'location' | 'status'
    > | null;
    const lateMinutes = calculateLateMinutes(nextClockIn, shift?.planned_start);

    let takenBreakMinutes = existing.taken_break_minutes as number;
    let requiredBreakMinutes = existing.required_break_minutes as number;
    let breakRuleMet = existing.break_rule_met as boolean | null;
    let netWorkMinutes = existing.net_work_minutes as number | null;

    if (nextClockOut) {
      const { data: rulesData, error: rulesErr } = await supabase
        .from('break_rules')
        .select('*')
        .order('min_work_minutes', { ascending: true });

      if (rulesErr) {
        throw internalError(`Failed to load break rules: ${rulesErr.message}`);
      }

      const breaks = (existing.breaks ?? []) as Break[];
      takenBreakMinutes = calculateTakenBreakMinutes(breaks, nextClockOut);
      const grossMinutes = minutesBetween(nextClockIn, nextClockOut);
      const breakEval = evaluateBreakRules(
        grossMinutes,
        takenBreakMinutes,
        (rulesData ?? []) as BreakRule[]
      );
      requiredBreakMinutes = breakEval.requiredBreakMinutes;
      breakRuleMet = breakEval.breakRuleMet;
      netWorkMinutes = Math.max(0, grossMinutes - takenBreakMinutes);
    }

    const { data: updated, error: updateErr } = await supabase
      .from('time_entries')
      .update({
        clock_in: nextClockIn,
        clock_out: nextClockOut,
        status: 'corrected',
        corrected_by: adminUserId,
        correction_note: input.correctionNote,
        late_minutes: lateMinutes,
        taken_break_minutes: takenBreakMinutes,
        required_break_minutes: requiredBreakMinutes,
        break_rule_met: breakRuleMet,
        net_work_minutes: netWorkMinutes,
      })
      .eq('id', entryId)
      .select(
        '*, breaks(*), shift:shifts(id, planned_start, planned_end, location, status), employee:profiles!time_entries_user_id_fkey(id, name, email, avatar_url, weekly_target_hours)'
      )
      .single();

    if (updateErr || !updated) {
      throw internalError(`Failed to correct time entry: ${updateErr?.message ?? 'unknown error'}`);
    }

    return enrichEntry(updated);
  },

  async approveEntry(supabase: SupabaseClient, entryId: string): Promise<EnrichedTimeEntry> {
    const { data: existing, error: fetchErr } = await supabase
      .from('time_entries')
      .select('id, clock_out')
      .eq('id', entryId)
      .maybeSingle<Pick<TimeEntry, 'id' | 'clock_out'>>();

    if (fetchErr) {
      throw internalError(`Failed to load time entry: ${fetchErr.message}`);
    }
    if (!existing) {
      throw notFound('Time entry not found');
    }
    if (existing.clock_out === null) {
      throw badRequest('Cannot approve an open time entry before clock-out');
    }

    const { data: updated, error: updateErr } = await supabase
      .from('time_entries')
      .update({ status: 'approved' })
      .eq('id', entryId)
      .select(
        '*, breaks(*), shift:shifts(id, planned_start, planned_end, location, status), employee:profiles!time_entries_user_id_fkey(id, name, email, avatar_url, weekly_target_hours)'
      )
      .single();

    if (updateErr || !updated) {
      throw internalError(`Failed to approve time entry: ${updateErr?.message ?? 'unknown error'}`);
    }

    return enrichEntry(updated);
  },
};

export type TimeEntriesService = typeof timeEntriesService;
