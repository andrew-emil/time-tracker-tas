import type { Break, BreakRule } from '../types/database.js';

export const DEFAULT_DAILY_STANDARD_MINUTES = 480; // 8 hours

export function minutesBetween(startIso: string, endIso: string): number {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return 0;
  }
  return Math.floor((endMs - startMs) / 60_000);
}

export function calculateTakenBreakMinutes(
  breaks: Pick<Break, 'start_at' | 'end_at'>[],
  fallbackEndIso?: string
): number {
  let total = 0;
  for (const b of breaks) {
    const end = b.end_at ?? fallbackEndIso;
    if (!end) continue;
    total += minutesBetween(b.start_at, end);
  }
  return total;
}

export interface BreakEvaluationResult {
  requiredBreakMinutes: number;
  breakRuleMet: boolean;
  warning: string | null;
}

export function evaluateBreakRules(
  grossMinutes: number,
  takenBreakMinutes: number,
  rules: Pick<BreakRule, 'min_work_minutes' | 'required_break_minutes'>[]
): BreakEvaluationResult {
  let applicableRule: Pick<BreakRule, 'min_work_minutes' | 'required_break_minutes'> | null =
    null;

  for (const rule of rules) {
    if (grossMinutes >= rule.min_work_minutes) {
      if (!applicableRule || rule.min_work_minutes > applicableRule.min_work_minutes) {
        applicableRule = rule;
      }
    }
  }

  if (!applicableRule) {
    return {
      requiredBreakMinutes: 0,
      breakRuleMet: true,
      warning: null,
    };
  }

  const required = applicableRule.required_break_minutes;
  const met = takenBreakMinutes >= required;

  return {
    requiredBreakMinutes: required,
    breakRuleMet: met,
    warning: met
      ? null
      : `Break rule not met: ${required} min required after ${Math.round(
          applicableRule.min_work_minutes / 60
        )}h, only ${takenBreakMinutes} min taken.`,
  };
}

export function calculateLateMinutes(
  clockInIso: string,
  plannedStartIso?: string | null
): number {
  if (!plannedStartIso) return 0;
  return minutesBetween(plannedStartIso, clockInIso);
}

export function calculateDailyOvertimeMinutes(
  netWorkMinutes: number,
  plannedMinutes?: number | null
): number {
  const baseline =
    plannedMinutes && plannedMinutes > 0 ? plannedMinutes : DEFAULT_DAILY_STANDARD_MINUTES;
  return Math.max(0, netWorkMinutes - baseline);
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}
