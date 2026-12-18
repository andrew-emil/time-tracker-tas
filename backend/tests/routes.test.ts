import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import { unauthorized } from '../src/lib/errors.js';
import type { AuthService } from '../src/services/auth.service.js';
import type { ReportsService } from '../src/services/reports.service.js';
import type { ShiftsService } from '../src/services/shifts.service.js';
import type { TimeEntriesService } from '../src/services/time-entries.service.js';
import type { AuthenticatedUser, Break, Shift } from '../src/types/database.js';

const EMPLOYEE_USER: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'employee@timeclock.dev',
  name: 'Omar Hassan',
  role: 'employee',
  weeklyTargetHours: 40,
  avatarUrl: null,
  accessToken: 'employee-token',
};

const ADMIN_USER: AuthenticatedUser = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'admin@timeclock.dev',
  name: 'Nadia Mansour',
  role: 'admin',
  weeklyTargetHours: 40,
  avatarUrl: null,
  accessToken: 'admin-token',
};

const SAMPLE_ENTRY_ID = '33333333-3333-4333-8333-333333333333';
const SAMPLE_BREAK_ID = '44444444-4444-4444-8444-444444444444';
const SAMPLE_SHIFT_ID = '55555555-5555-4555-8555-555555555555';

function createTestDeps() {
  const sampleShift: Shift = {
    id: SAMPLE_SHIFT_ID,
    user_id: EMPLOYEE_USER.id,
    planned_start: '2026-12-17T09:00:00.000Z',
    planned_end: '2026-12-17T17:00:00.000Z',
    location: 'Cairo HQ',
    status: 'scheduled',
    created_at: '2026-12-16T09:00:00.000Z',
    updated_at: '2026-12-16T09:00:00.000Z',
  };

  const sampleBreak: Break = {
    id: SAMPLE_BREAK_ID,
    time_entry_id: SAMPLE_ENTRY_ID,
    start_at: '2026-12-17T12:00:00.000Z',
    end_at: null,
    created_at: '2026-12-17T12:00:00.000Z',
  };

  const authService: AuthService = {
    register: vi.fn(),
    login: vi.fn(),
    forgotPassword: vi.fn(),
    getMe: vi.fn(async (_supa, userId) => ({
      id: userId,
      email: EMPLOYEE_USER.email,
      name: EMPLOYEE_USER.name,
      role: EMPLOYEE_USER.role,
      weeklyTargetHours: 40,
      avatarUrl: null,
    })),
    uploadAvatar: vi.fn(),
    listBreakRules: vi.fn(async () => []),
    listEmployees: vi.fn(async () => []),
  };

  const shiftsService: ShiftsService = {
    getMyShifts: vi.fn(async () => [sampleShift]),
    listAllShifts: vi.fn(async () => [sampleShift]),
    createShift: vi.fn(async () => sampleShift),
    updateShift: vi.fn(async () => sampleShift),
  };

  const timeEntriesService: TimeEntriesService = {
    clockIn: vi.fn(async () => ({
      id: SAMPLE_ENTRY_ID,
      user_id: EMPLOYEE_USER.id,
      shift_id: SAMPLE_SHIFT_ID,
      clock_in: '2026-12-17T09:05:00.000Z',
      clock_out: null,
      status: 'pending',
      corrected_by: null,
      correction_note: null,
      taken_break_minutes: 0,
      required_break_minutes: 0,
      break_rule_met: null,
      net_work_minutes: null,
      late_minutes: 5,
      created_at: '2026-12-17T09:05:00.000Z',
      updated_at: '2026-12-17T09:05:00.000Z',
      breaks: [],
      shift: sampleShift,
      overtimeMinutes: 0,
    })),
    clockOut: vi.fn(async () => ({
      entry: {
        id: SAMPLE_ENTRY_ID,
        user_id: EMPLOYEE_USER.id,
        shift_id: SAMPLE_SHIFT_ID,
        clock_in: '2026-12-17T09:05:00.000Z',
        clock_out: '2026-12-17T17:15:00.000Z',
        status: 'pending',
        corrected_by: null,
        correction_note: null,
        taken_break_minutes: 30,
        required_break_minutes: 30,
        break_rule_met: true,
        net_work_minutes: 460,
        late_minutes: 5,
        created_at: '2026-12-17T09:05:00.000Z',
        updated_at: '2026-12-17T17:15:00.000Z',
        breaks: [{ ...sampleBreak, end_at: '2026-12-17T12:30:00.000Z' }],
        shift: sampleShift,
        overtimeMinutes: 0,
      },
      breakSummary: {
        requiredBreakMinutes: 30,
        breakRuleMet: true,
        warning: null,
        takenBreakMinutes: 30,
        netWorkMinutes: 460,
      },
    })),
    startBreak: vi.fn(async () => sampleBreak),
    endBreak: vi.fn(async () => ({
      break: { ...sampleBreak, end_at: '2026-12-17T12:30:00.000Z' },
      durationMinutes: 30,
    })),
    getMyEntries: vi.fn(async () => ({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    })),
    listAllEntries: vi.fn(async () => ({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
    })),
    correctEntry: vi.fn(async (_supa, adminId, entryId, input) => ({
      id: entryId,
      user_id: EMPLOYEE_USER.id,
      shift_id: SAMPLE_SHIFT_ID,
      clock_in: input.clockIn ?? '2026-12-17T09:00:00.000Z',
      clock_out: input.clockOut ?? '2026-12-17T17:00:00.000Z',
      status: 'corrected',
      corrected_by: adminId,
      correction_note: input.correctionNote,
      taken_break_minutes: 30,
      required_break_minutes: 30,
      break_rule_met: true,
      net_work_minutes: 450,
      late_minutes: 0,
      created_at: '2026-12-17T09:00:00.000Z',
      updated_at: '2026-12-17T18:00:00.000Z',
      breaks: [],
      shift: sampleShift,
      overtimeMinutes: 0,
    })),
    approveEntry: vi.fn(async (_supa, entryId) => ({
      id: entryId,
      user_id: EMPLOYEE_USER.id,
      shift_id: SAMPLE_SHIFT_ID,
      clock_in: '2026-12-17T09:00:00.000Z',
      clock_out: '2026-12-17T17:00:00.000Z',
      status: 'approved',
      corrected_by: null,
      correction_note: null,
      taken_break_minutes: 30,
      required_break_minutes: 30,
      break_rule_met: true,
      net_work_minutes: 450,
      late_minutes: 0,
      created_at: '2026-12-17T09:00:00.000Z',
      updated_at: '2026-12-17T18:00:00.000Z',
      breaks: [],
      shift: sampleShift,
      overtimeMinutes: 0,
    })),
  };

  const reportsService: ReportsService = {
    getSummary: vi.fn(async (_supa, query) => ({
      period: query.period,
      range: {
        from: '2026-12-10T00:00:00.000Z',
        to: '2026-12-17T23:59:59.999Z',
      },
      kpis: {
        clockedInNow: 2,
        totalHours: 160,
        overtimeHours: 12,
        lateArrivalsCount: 3,
        lateArrivalsToday: 1,
      },
      byPeriod: [],
      byEmployee: [],
    })),
    exportCsv: vi.fn(async () => ({
      csv: 'Entry ID,Employee Name\r\n1,Omar Hassan',
      filename: 'time-report-week.csv',
      storagePath: 'reports/time-report-week.csv',
    })),
  };

  const authVerifier = async (token: string): Promise<AuthenticatedUser> => {
    if (token === 'employee-token') return EMPLOYEE_USER;
    if (token === 'admin-token') return ADMIN_USER;
    throw unauthorized('Invalid token');
  };

  return {
    authVerifier,
    authService,
    shiftsService,
    timeEntriesService,
    reportsService,
  };
}

describe('Fastify API routes & contracts', () => {
  it('GET /health returns 200 ok', async () => {
    const app = await buildApp({ deps: createTestDeps() });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
    await app.close();
  });

  it('returns consistent { statusCode, error, message } on Zod validation errors', async () => {
    const app = await buildApp({ deps: createTestDeps() });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { name: 'A', email: 'not-an-email', password: '123' },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: expect.any(String),
    });
    await app.close();
  });

  it('returns 401 on protected routes when token is missing', async () => {
    const app = await buildApp({ deps: createTestDeps() });
    const res = await app.inject({ method: 'GET', url: '/auth/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({
      statusCode: 401,
      error: 'Unauthorized',
      message: expect.any(String),
    });
    await app.close();
  });

  it('enforces admin/manager RBAC with 403 on admin routes for employees', async () => {
    const app = await buildApp({ deps: createTestDeps() });

    const endpoints = [
      { method: 'GET' as const, url: '/shifts' },
      { method: 'PATCH' as const, url: `/time-entries/${SAMPLE_ENTRY_ID}/approve` },
      { method: 'GET' as const, url: '/reports/summary' },
    ];

    for (const ep of endpoints) {
      const res = await app.inject({
        method: ep.method,
        url: ep.url,
        headers: { authorization: 'Bearer employee-token' },
      });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toEqual({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Admin or manager access required',
      });
    }

    await app.close();
  });

  it('supports employee clock-in -> start break -> end break -> clock-out flow', async () => {
    const app = await buildApp({ deps: createTestDeps() });
    const headers = { authorization: 'Bearer employee-token' };

    const clockInRes = await app.inject({
      method: 'POST',
      url: '/time-entries/clock-in',
      headers,
    });
    expect(clockInRes.statusCode).toBe(201);
    expect(clockInRes.json().data.id).toBe(SAMPLE_ENTRY_ID);

    const startBreakRes = await app.inject({
      method: 'POST',
      url: `/time-entries/${SAMPLE_ENTRY_ID}/breaks`,
      headers,
    });
    expect(startBreakRes.statusCode).toBe(201);
    expect(startBreakRes.json().data.id).toBe(SAMPLE_BREAK_ID);

    const endBreakRes = await app.inject({
      method: 'PATCH',
      url: `/breaks/${SAMPLE_BREAK_ID}/end`,
      headers,
    });
    expect(endBreakRes.statusCode).toBe(200);
    expect(endBreakRes.json().durationMinutes).toBe(30);

    const clockOutRes = await app.inject({
      method: 'POST',
      url: '/time-entries/clock-out',
      headers,
    });
    expect(clockOutRes.statusCode).toBe(200);
    expect(clockOutRes.json().breakSummary.breakRuleMet).toBe(true);

    await app.close();
  });

  it('requires mandatory correctionNote on PATCH /time-entries/:id', async () => {
    const app = await buildApp({ deps: createTestDeps() });
    const headers = { authorization: 'Bearer admin-token' };

    const missingNoteRes = await app.inject({
      method: 'PATCH',
      url: `/time-entries/${SAMPLE_ENTRY_ID}`,
      headers,
      payload: {
        clockOut: '2026-12-17T17:30:00.000Z',
      },
    });
    expect(missingNoteRes.statusCode).toBe(400);
    expect(missingNoteRes.json().error).toBe('Bad Request');

    const validRes = await app.inject({
      method: 'PATCH',
      url: `/time-entries/${SAMPLE_ENTRY_ID}`,
      headers,
      payload: {
        clockOut: '2026-12-17T17:30:00.000Z',
        correctionNote: 'Forgot to clock out before leaving site',
      },
    });
    expect(validRes.statusCode).toBe(200);
    expect(validRes.json().data.status).toBe('corrected');
    expect(validRes.json().data.corrected_by).toBe(ADMIN_USER.id);

    await app.close();
  });

  it('returns CSV download with storage path header on GET /reports/export', async () => {
    const app = await buildApp({ deps: createTestDeps() });
    const res = await app.inject({
      method: 'GET',
      url: '/reports/export?period=week',
      headers: { authorization: 'Bearer admin-token' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('attachment; filename=');
    expect(res.headers['x-export-storage-path']).toBe('reports/time-report-week.csv');
    expect(res.body).toContain('Entry ID,Employee Name');

    await app.close();
  });

  it('allows CORS preflight PATCH and approves time entry for admin', async () => {
    const app = await buildApp({
      corsOrigin: 'http://localhost:3000',
      deps: createTestDeps(),
    });

    const preflightRes = await app.inject({
      method: 'OPTIONS',
      url: `/time-entries/${SAMPLE_ENTRY_ID}/approve`,
      headers: {
        origin: 'http://localhost:3000',
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': 'authorization,content-type',
      },
    });
    expect(preflightRes.statusCode).toBe(204);
    expect(preflightRes.headers['access-control-allow-methods']).toContain('PATCH');

    const approveRes = await app.inject({
      method: 'PATCH',
      url: `/time-entries/${SAMPLE_ENTRY_ID}/approve`,
      headers: {
        origin: 'http://localhost:3000',
        authorization: 'Bearer admin-token',
      },
    });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.json().data.status).toBe('approved');

    await app.close();
  });
});
