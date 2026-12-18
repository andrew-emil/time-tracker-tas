import axios, { AxiosError } from 'axios';
import { Platform } from 'react-native';
import { getStoredToken } from './storage';
import type {
  ApiErrorBody,
  AuthSessionResponse,
  Break,
  BreakRule,
  ClockOutResponse,
  PaginatedResponse,
  Shift,
  TimeEntry,
  UserProfile,
} from '@/types/api';

const DEFAULT_API_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL
).replace(/\/+$/, '');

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

let unauthorizedListener: (() => void) | null = null;

export function setUnauthorizedListener(listener: (() => void) | null): void {
  unauthorizedListener = listener;
}

const client = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

client.interceptors.request.use(async (config) => {
  const token = await getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

client.interceptors.response.use(
  (response) => response,
  (err: AxiosError<ApiErrorBody>) => {
    const statusCode = err.response?.status ?? 0;
    const data = err.response?.data;

    if (statusCode === 401 && unauthorizedListener) {
      unauthorizedListener();
    }

    if (data && typeof data.message === 'string') {
      return Promise.reject(
        new ApiError({
          statusCode: data.statusCode ?? statusCode,
          error: data.error ?? 'Error',
          message: data.message,
        })
      );
    }

    return Promise.reject(
      new ApiError({
        statusCode: statusCode || 503,
        error: statusCode ? 'Request Error' : 'Network Error',
        message: err.message || 'Unable to connect to the Time Tracker server.',
      })
    );
  }
);

export const api = {
  async login(email: string, password: string): Promise<AuthSessionResponse> {
    const { data } = await client.post<AuthSessionResponse>('/auth/login', {
      email: email.trim().toLowerCase(),
      password,
    });
    return data;
  },

  async register(name: string, email: string, password: string): Promise<AuthSessionResponse> {
    const { data } = await client.post<AuthSessionResponse>('/auth/register', {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
    });
    return data;
  },

  async forgotPassword(email: string): Promise<{ message: string }> {
    const { data } = await client.post<{ message: string }>('/auth/forgot-password', {
      email: email.trim().toLowerCase(),
    });
    return data;
  },

  async getMe(): Promise<UserProfile> {
    const { data } = await client.get<{ user: UserProfile }>('/auth/me');
    return data.user;
  },

  async uploadAvatar(
    uri: string,
    mimeType: string,
    fileName: string
  ): Promise<{ avatarUrl: string; user: UserProfile }> {
    const form = new FormData();
    form.append('file', {
      uri,
      type: mimeType,
      name: fileName,
    } as unknown as Blob);

    const { data } = await client.post<{ avatarUrl: string; user: UserProfile }>(
      '/auth/me/avatar',
      form,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return data;
  },

  async getBreakRules(): Promise<BreakRule[]> {
    const { data } = await client.get<{ data: BreakRule[] }>('/break-rules');
    return data.data;
  },

  async getMyShifts(params?: { from?: string; to?: string }): Promise<Shift[]> {
    const { data } = await client.get<{ data: Shift[] }>('/shifts/my', { params });
    return data.data;
  },

  async clockIn(): Promise<TimeEntry> {
    const { data } = await client.post<{ data: TimeEntry }>('/time-entries/clock-in');
    return data.data;
  },

  async clockOut(): Promise<ClockOutResponse> {
    const { data } = await client.post<ClockOutResponse>('/time-entries/clock-out');
    return data;
  },

  async startBreak(entryId: string): Promise<Break> {
    const { data } = await client.post<{ data: Break }>(
      `/time-entries/${entryId}/breaks`
    );
    return data.data;
  },

  async endBreak(breakId: string): Promise<{ data: Break; durationMinutes: number }> {
    const { data } = await client.patch<{ data: Break; durationMinutes: number }>(
      `/breaks/${breakId}/end`
    );
    return data;
  },

  async getMyEntries(params?: {
    page?: number;
    limit?: number;
    from?: string;
    to?: string;
  }): Promise<PaginatedResponse<TimeEntry>> {
    const { data } = await client.get<PaginatedResponse<TimeEntry>>('/time-entries/my', {
      params,
    });
    return data;
  },
};
