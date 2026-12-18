import type {
  ApiErrorBody,
  BreakRule,
  PaginatedResponse,
  ReportSummaryResponse,
  Shift,
  ShiftStatus,
  ShiftWithEmployee,
  TimeEntry,
  TimeEntryStatus,
  UserProfile,
} from '@/types/api';
import { supabase } from './supabase';

const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(
  /\/+$/,
  ''
);

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly error: string;

  constructor(body: ApiErrorBody) {
    super(body.message);
    this.name = 'ApiError';
    this.statusCode = body.statusCode;
    this.error = body.error;
  }
}

async function getAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new ApiError({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Your session has expired. Please sign in again.',
    });
  }
  return token;
}

function buildQueryString(
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<T> {
  const token = options.token ?? (await getAccessToken());
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let parsed: ApiErrorBody | null = null;
    try {
      parsed = (await response.json()) as ApiErrorBody;
    } catch {
      parsed = null;
    }
    throw new ApiError(
      parsed ?? {
        statusCode: response.status,
        error: response.statusText || 'Error',
        message: `Request failed with status ${response.status}`,
      }
    );
  }

  return (await response.json()) as T;
}

export interface GetShiftsParams {
  userId?: string;
  weekStart?: string;
  from?: string;
  to?: string;
  includeCancelled?: boolean;
}

export interface CreateShiftInput {
  userId: string;
  plannedStart: string;
  plannedEnd: string;
  location: string;
}

export interface UpdateShiftInput {
  plannedStart?: string;
  plannedEnd?: string;
  location?: string;
  status?: ShiftStatus;
}

export interface GetTimeEntriesParams {
  userId?: string;
  date?: string;
  from?: string;
  to?: string;
  status?: TimeEntryStatus;
  page?: number;
  limit?: number;
}

export interface CorrectTimeEntryInput {
  clockIn?: string;
  clockOut?: string;
  correctionNote: string;
}

export interface GetReportParams {
  period?: 'day' | 'week' | 'month';
  from?: string;
  to?: string;
  userId?: string;
}

export const api = {
  async getMe(token?: string): Promise<UserProfile> {
    const res = await apiFetch<{ user: UserProfile }>('/auth/me', { token });
    return res.user;
  },

  async getEmployees(): Promise<UserProfile[]> {
    const res = await apiFetch<{ data: UserProfile[] }>('/employees');
    return res.data;
  },

  async getBreakRules(): Promise<BreakRule[]> {
    const res = await apiFetch<{ data: BreakRule[] }>('/break-rules');
    return res.data;
  },

  async getShifts(params: GetShiftsParams = {}): Promise<ShiftWithEmployee[]> {
    const qs = buildQueryString({
      userId: params.userId,
      weekStart: params.weekStart,
      from: params.from,
      to: params.to,
      includeCancelled: params.includeCancelled ? 'true' : undefined,
    });
    const res = await apiFetch<{ data: ShiftWithEmployee[] }>(`/shifts${qs}`);
    return res.data;
  },

  async createShift(input: CreateShiftInput): Promise<Shift> {
    const res = await apiFetch<{ data: Shift }>('/shifts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async updateShift(id: string, input: UpdateShiftInput): Promise<Shift> {
    const res = await apiFetch<{ data: Shift }>(`/shifts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async getTimeEntries(
    params: GetTimeEntriesParams = {}
  ): Promise<PaginatedResponse<TimeEntry>> {
    const qs = buildQueryString({
      userId: params.userId,
      date: params.date,
      from: params.from,
      to: params.to,
      status: params.status,
      page: params.page,
      limit: params.limit,
    });
    return apiFetch<PaginatedResponse<TimeEntry>>(`/time-entries${qs}`);
  },

  async correctTimeEntry(
    id: string,
    input: CorrectTimeEntryInput
  ): Promise<TimeEntry> {
    const res = await apiFetch<{ data: TimeEntry }>(`/time-entries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async approveTimeEntry(id: string): Promise<TimeEntry> {
    const res = await apiFetch<{ data: TimeEntry }>(`/time-entries/${id}/approve`, {
      method: 'PATCH',
    });
    return res.data;
  },

  async getReportSummary(params: GetReportParams = {}): Promise<ReportSummaryResponse> {
    const qs = buildQueryString({
      period: params.period,
      from: params.from,
      to: params.to,
      userId: params.userId,
    });
    return apiFetch<ReportSummaryResponse>(`/reports/summary${qs}`);
  },

  async exportReportCsv(
    params: GetReportParams = {}
  ): Promise<{ filename: string; storagePath: string | null }> {
    const token = await getAccessToken();
    const qs = buildQueryString({
      period: params.period,
      from: params.from,
      to: params.to,
      userId: params.userId,
    });

    const response = await fetch(`${API_BASE_URL}/reports/export${qs}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      let parsed: ApiErrorBody | null = null;
      try {
        parsed = (await response.json()) as ApiErrorBody;
      } catch {
        parsed = null;
      }
      throw new ApiError(
        parsed ?? {
          statusCode: response.status,
          error: response.statusText || 'Error',
          message: 'Failed to export CSV report',
        }
      );
    }

    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match?.[1] ?? `time-report-${params.period ?? 'week'}.csv`;
    const storagePath = response.headers.get('X-Export-Storage-Path');

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);

    return { filename, storagePath };
  },
};
