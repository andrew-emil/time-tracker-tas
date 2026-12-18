import type { FastifyRequest } from 'fastify';
import { forbidden, unauthorized } from '../lib/errors.js';
import { createUserSupabaseClient, getSupabaseAdmin } from '../lib/supabase.js';
import type { AuthenticatedUser, Profile, UserRole } from '../types/database.js';

export type AuthVerifier = (accessToken: string) => Promise<AuthenticatedUser>;

function parseUserRole(raw: unknown): UserRole {
  if (raw === 'admin' || raw === 'manager' || raw === 'employee') {
    return raw;
  }
  return 'employee';
}

export async function defaultAuthVerifier(accessToken: string): Promise<AuthenticatedUser> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.getUser(accessToken);

  if (error || !data.user) {
    throw unauthorized('Invalid or expired authentication token');
  }

  const authUser = data.user;
  const userClient = createUserSupabaseClient(accessToken);

  const { data: profileData } = await userClient
    .from('profiles')
    .select('id, name, email, role, weekly_target_hours, avatar_url')
    .eq('id', authUser.id)
    .maybeSingle<Pick<Profile, 'id' | 'name' | 'email' | 'role' | 'weekly_target_hours' | 'avatar_url'>>();

  const appMetaRole = authUser.app_metadata?.role;
  const role = parseUserRole(appMetaRole ?? profileData?.role);

  const fallbackName =
    typeof authUser.user_metadata?.name === 'string' && authUser.user_metadata.name.trim()
      ? authUser.user_metadata.name.trim()
      : (authUser.email ?? 'User').split('@')[0] ?? 'User';

  return {
    id: authUser.id,
    email: profileData?.email ?? authUser.email ?? '',
    name: profileData?.name ?? fallbackName,
    role,
    weeklyTargetHours: Number(profileData?.weekly_target_hours ?? 40),
    avatarUrl: profileData?.avatar_url ?? null,
    accessToken,
  };
}

export function createAuthMiddleware(verifier: AuthVerifier = defaultAuthVerifier) {
  return async function authenticate(request: FastifyRequest): Promise<void> {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw unauthorized('Missing or malformed Authorization Bearer token');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw unauthorized('Empty authentication token');
    }

    const user = await verifier(token);
    request.user = user;
    if (!request.supabase) {
      request.supabase = createUserSupabaseClient(token);
    }
  };
}

export async function requireAdmin(request: FastifyRequest): Promise<void> {
  if (!request.user) {
    throw unauthorized('Authentication required');
  }
  if (request.user.role !== 'admin' && request.user.role !== 'manager') {
    throw forbidden('Admin or manager access required');
  }
}
