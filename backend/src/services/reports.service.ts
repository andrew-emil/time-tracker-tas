import type { SupabaseClient } from '@supabase/supabase-js';
import { internalError } from '../lib/errors.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import {
  calculateDailyOvertimeMinutes,
  minutesBetween,
  toCsv,
} from '../lib/time-calc.js';
import type { ReportQuery } from '../schemas/reports.schema.js';
import type { Profile, Shift, TimeEntry } from '../types/database.js';

interface ReportEntryRow extends TimeEntry {
  employee: Pick<Profile, 'id' | 'name' | 'email' | 'weekly_target_hours'> | null;
  shift: Pick<Shift, 'id' | 'planned_start' | 'planned_end' | 'location'> | null;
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

export interface ReportExportResult {
  csv: string;
  filename: string;
  storagePath: string | null;
}

function roundHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

function resolveRange(query: ReportQuery): { fromIso: string; toIso: string } {
  const now = new Date();
  const toDate = query.to
    ? new Date(query.to.length === 10 ? `${query.to}T23:59:59.999Z` : query.to)
    : now;

  if (query.from) {
    const fromDate = new Date(
      query.from.length === 10 ? `${query.from}T00:00:00.000Z` : query.from
    );
    return { fromIso: fromDate.toISOString(), toIso: toDate.toISOString() };
  }

  const daysBack = query.period === 'day' ? 7 : query.period === 'week' ? 28 : 90;
  const fromDate = new Date(toDate.getTime() - daysBack * 24 * 60 * 60 * 1000);
  fromDate.setUTCHours(0, 0, 0, 0);
  return { fromIso: fromDate.toISOString(), toIso: toDate.toISOString() };
}

function getBucketInfo(
  clockInIso: string,
  period: 'day' | 'week' | 'month'
): { key: string; label: string; startDate: string; endDate: string } {
  const d = new Date(clockInIso);
  if (period === 'day') {
    const key = d.toISOString().slice(0, 10);
    return { key, label: key, startDate: key, endDate: key };
  }

  if (period === 'month') {
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const key = `${year}-${month}`;
    const lastDay = new Date(Date.UTC(year, d.getUTCMonth() + 1, 0))
      .toISOString()
      .slice(0, 10);
    return {
      key,
      label: key,
      startDate: `${key}-01`,
      endDate: lastDay,
    };
  }

  // ISO week starting Monday (UTC)
  const dayOfWeek = (d.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dayOfWeek));
  const sunday = new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000);
  const startDate = monday.toISOString().slice(0, 10);
  const endDate = sunday.toISOString().slice(0, 10);
  return {
    key: startDate,
    label: `Week of ${startDate}`,
    startDate,
    endDate,
  };
}

async function fetchReportEntries(
  supabase: SupabaseClient,
  query: ReportQuery
): Promise<{ entries: ReportEntryRow[]; fromIso: string; toIso: string }> {
  const { fromIso, toIso } = resolveRange(query);

  let builder = supabase
    .from('time_entries')
    .select(
      '*, employee:profiles!time_entries_user_id_fkey(id, name, email, weekly_target_hours), shift:shifts(id, planned_start, planned_end, location)'
    )
    .gte('clock_in', fromIso)
    .lte('clock_in', toIso)
    .order('clock_in', { ascending: true });

  if (query.userId) {
    builder = builder.eq('user_id', query.userId);
  }

  const { data, error } = await builder;
  if (error) {
    throw internalError(`Failed to generate report: ${error.message}`);
  }

  return {
    entries: (data ?? []) as ReportEntryRow[],
    fromIso,
    toIso,
  };
}

export const reportsService = {
  async getSummary(
    supabase: SupabaseClient,
    query: ReportQuery
  ): Promise<ReportSummaryResponse> {
    const [{ entries, fromIso, toIso }, openCountResult, lateTodayResult] = await Promise.all([
      fetchReportEntries(supabase, query),
      supabase
        .from('time_entries')
        .select('id', { count: 'exact', head: true })
        .is('clock_out', null),
      (() => {
        const todayStart = new Date();
        todayStart.setUTCHours(0, 0, 0, 0);
        return supabase
          .from('time_entries')
          .select('id', { count: 'exact', head: true })
          .gte('clock_in', todayStart.toISOString())
          .gt('late_minutes', 0);
      })(),
    ]);

    if (openCountResult.error) {
      throw internalError(`Failed to count active clock-ins: ${openCountResult.error.message}`);
    }
    if (lateTodayResult.error) {
      throw internalError(`Failed to count late arrivals today: ${lateTodayResult.error.message}`);
    }

    let totalMinutes = 0;
    let totalOvertimeMinutes = 0;
    let lateArrivalsCount = 0;

    const bucketMap = new Map<
      string,
      {
        label: string;
        startDate: string;
        endDate: string;
        minutes: number;
        overtimeMinutes: number;
        lateArrivals: number;
        entryCount: number;
      }
    >();

    const employeeMap = new Map<
      string,
      {
        userId: string;
        name: string;
        email: string;
        weeklyTargetHours: number;
        minutes: number;
        overtimeMinutes: number;
        lateArrivals: number;
        entryCount: number;
      }
    >();

    for (const entry of entries) {
      const netMinutes =
        entry.net_work_minutes !== null
          ? entry.net_work_minutes
          : entry.clock_out
            ? Math.max(
                0,
                minutesBetween(entry.clock_in, entry.clock_out) - entry.taken_break_minutes
              )
            : 0;

      const plannedMinutes = entry.shift
        ? minutesBetween(entry.shift.planned_start, entry.shift.planned_end)
        : null;
      const overtimeMinutes =
        entry.clock_out !== null ? calculateDailyOvertimeMinutes(netMinutes, plannedMinutes) : 0;
      const isLate = entry.late_minutes > 0 ? 1 : 0;

      totalMinutes += netMinutes;
      totalOvertimeMinutes += overtimeMinutes;
      lateArrivalsCount += isLate;

      const bucketInfo = getBucketInfo(entry.clock_in, query.period);
      const bucket = bucketMap.get(bucketInfo.key) ?? {
        label: bucketInfo.label,
        startDate: bucketInfo.startDate,
        endDate: bucketInfo.endDate,
        minutes: 0,
        overtimeMinutes: 0,
        lateArrivals: 0,
        entryCount: 0,
      };
      bucket.minutes += netMinutes;
      bucket.overtimeMinutes += overtimeMinutes;
      bucket.lateArrivals += isLate;
      bucket.entryCount += 1;
      bucketMap.set(bucketInfo.key, bucket);

      const empId = entry.user_id;
      const emp = employeeMap.get(empId) ?? {
        userId: empId,
        name: entry.employee?.name ?? 'Unknown',
        email: entry.employee?.email ?? '',
        weeklyTargetHours: Number(entry.employee?.weekly_target_hours ?? 40),
        minutes: 0,
        overtimeMinutes: 0,
        lateArrivals: 0,
        entryCount: 0,
      };
      emp.minutes += netMinutes;
      emp.overtimeMinutes += overtimeMinutes;
      emp.lateArrivals += isLate;
      emp.entryCount += 1;
      employeeMap.set(empId, emp);
    }

    const byPeriod: PeriodBucketSummary[] = Array.from(bucketMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, b]) => ({
        label: b.label,
        startDate: b.startDate,
        endDate: b.endDate,
        totalHours: roundHours(b.minutes),
        overtimeHours: roundHours(b.overtimeMinutes),
        lateArrivals: b.lateArrivals,
        entryCount: b.entryCount,
      }));

    const byEmployee: EmployeeSummary[] = Array.from(employeeMap.values())
      .sort((a, b) => b.minutes - a.minutes)
      .map((e) => ({
        userId: e.userId,
        name: e.name,
        email: e.email,
        weeklyTargetHours: e.weeklyTargetHours,
        totalHours: roundHours(e.minutes),
        overtimeHours: roundHours(e.overtimeMinutes),
        lateArrivals: e.lateArrivals,
        entryCount: e.entryCount,
      }));

    return {
      period: query.period,
      range: { from: fromIso, to: toIso },
      kpis: {
        clockedInNow: openCountResult.count ?? 0,
        totalHours: roundHours(totalMinutes),
        overtimeHours: roundHours(totalOvertimeMinutes),
        lateArrivalsCount,
        lateArrivalsToday: lateTodayResult.count ?? 0,
      },
      byPeriod,
      byEmployee,
    };
  },

  async exportCsv(
    supabase: SupabaseClient,
    query: ReportQuery
  ): Promise<ReportExportResult> {
    const { entries } = await fetchReportEntries(supabase, query);

    const headers = [
      'Entry ID',
      'Employee Name',
      'Employee Email',
      'Shift Location',
      'Planned Start',
      'Planned End',
      'Clock In',
      'Clock Out',
      'Taken Break (min)',
      'Required Break (min)',
      'Break Rule Met',
      'Net Work (hours)',
      'Overtime (hours)',
      'Late (min)',
      'Status',
      'Correction Note',
    ];

    const rows = entries.map((entry) => {
      const netMinutes =
        entry.net_work_minutes !== null
          ? entry.net_work_minutes
          : entry.clock_out
            ? Math.max(
                0,
                minutesBetween(entry.clock_in, entry.clock_out) - entry.taken_break_minutes
              )
            : 0;
      const plannedMinutes = entry.shift
        ? minutesBetween(entry.shift.planned_start, entry.shift.planned_end)
        : null;
      const overtimeMinutes =
        entry.clock_out !== null ? calculateDailyOvertimeMinutes(netMinutes, plannedMinutes) : 0;

      return [
        entry.id,
        entry.employee?.name ?? 'Unknown',
        entry.employee?.email ?? '',
        entry.shift?.location ?? 'Unscheduled',
        entry.shift?.planned_start ?? '',
        entry.shift?.planned_end ?? '',
        entry.clock_in,
        entry.clock_out ?? 'Open',
        entry.taken_break_minutes,
        entry.required_break_minutes,
        entry.break_rule_met === null ? '' : entry.break_rule_met ? 'Yes' : 'No',
        roundHours(netMinutes),
        roundHours(overtimeMinutes),
        entry.late_minutes,
        entry.status,
        entry.correction_note ?? '',
      ];
    });

    const csv = toCsv(headers, rows);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `time-report-${query.period}-${stamp}.csv`;
    const storageKey = `reports/${filename}`;

    let storagePath: string | null = null;
    try {
      const admin = getSupabaseAdmin();
      const { error: uploadErr } = await admin.storage
        .from('exports')
        .upload(storageKey, Buffer.from(csv, 'utf8'), {
          contentType: 'text/csv; charset=utf-8',
          upsert: true,
        });
      if (!uploadErr) {
        storagePath = storageKey;
      }
    } catch {
      // Non-fatal if Storage bucket is not yet reachable in non-live environments
      storagePath = null;
    }

    return {
      csv,
      filename,
      storagePath,
    };
  },
};

export type ReportsService = typeof reportsService;
