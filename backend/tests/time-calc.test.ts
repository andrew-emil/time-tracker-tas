import { describe, expect, it } from 'vitest';
import {
  calculateDailyOvertimeMinutes,
  calculateLateMinutes,
  calculateTakenBreakMinutes,
  evaluateBreakRules,
  minutesBetween,
  toCsv,
} from '../src/lib/time-calc.js';

describe('time-calc utilities', () => {
  it('computes minutesBetween accurately and clamps negatives to 0', () => {
    expect(
      minutesBetween('2026-12-17T09:00:00.000Z', '2026-12-17T10:35:00.000Z')
    ).toBe(95);
    expect(
      minutesBetween('2026-12-17T10:00:00.000Z', '2026-12-17T09:00:00.000Z')
    ).toBe(0);
  });

  it('evaluates break rules across thresholds (<6h, 6h met/unmet, 9h+)', () => {
    const rules = [
      { min_work_minutes: 360, required_break_minutes: 30 },
      { min_work_minutes: 540, required_break_minutes: 45 },
    ];

    // Under 6 hours: no break required
    expect(evaluateBreakRules(300, 0, rules)).toEqual({
      requiredBreakMinutes: 0,
      breakRuleMet: true,
      warning: null,
    });

    // 6.5 hours with 30 min break: met
    expect(evaluateBreakRules(390, 30, rules)).toEqual({
      requiredBreakMinutes: 30,
      breakRuleMet: true,
      warning: null,
    });

    // 7 hours with 15 min break: unmet with warning
    const unmet6h = evaluateBreakRules(420, 15, rules);
    expect(unmet6h.requiredBreakMinutes).toBe(30);
    expect(unmet6h.breakRuleMet).toBe(false);
    expect(unmet6h.warning).toContain('30 min required');

    // 9.5 hours requires 45 min
    const unmet9h = evaluateBreakRules(570, 30, rules);
    expect(unmet9h.requiredBreakMinutes).toBe(45);
    expect(unmet9h.breakRuleMet).toBe(false);
    expect(unmet9h.warning).toContain('45 min required');
  });

  it('calculates taken break minutes including fallback end time', () => {
    const total = calculateTakenBreakMinutes(
      [
        {
          start_at: '2026-12-17T12:00:00.000Z',
          end_at: '2026-12-17T12:20:00.000Z',
        },
        {
          start_at: '2026-12-17T15:00:00.000Z',
          end_at: null,
        },
      ],
      '2026-12-17T15:15:00.000Z'
    );
    expect(total).toBe(35);
  });

  it('calculates late minutes for early, on-time, and late arrivals', () => {
    const plannedStart = '2026-12-17T09:00:00.000Z';
    expect(calculateLateMinutes('2026-12-17T08:50:00.000Z', plannedStart)).toBe(0);
    expect(calculateLateMinutes('2026-12-17T09:00:00.000Z', plannedStart)).toBe(0);
    expect(calculateLateMinutes('2026-12-17T09:22:00.000Z', plannedStart)).toBe(22);
    expect(calculateLateMinutes('2026-12-17T09:22:00.000Z', null)).toBe(0);
  });

  it('calculates daily overtime against shift length or 8h default', () => {
    expect(calculateDailyOvertimeMinutes(480, 480)).toBe(0);
    expect(calculateDailyOvertimeMinutes(555, 480)).toBe(75);
    expect(calculateDailyOvertimeMinutes(510, null)).toBe(30);
  });

  it('escapes CSV commas, quotes, and newlines properly', () => {
    const csv = toCsv(
      ['Name', 'Note'],
      [
        ['Omar, Hassan', 'Line "1"\nLine 2'],
        ['Sara', null],
      ]
    );
    expect(csv).toBe('Name,Note\r\n"Omar, Hassan","Line ""1""\nLine 2"\r\nSara,');
  });
});
