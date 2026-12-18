import type { SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from '../config/env.js';
import { badRequest, conflict, internalError, notFound, unauthorized } from '../lib/errors.js';
import { createSupabaseAnonClient, getSupabaseAdmin } from '../lib/supabase.js';
import type { ForgotPasswordInput, LoginInput, RegisterInput } from '../schemas/auth.schema.js';
import type { AuthenticatedUser, BreakRule, Profile } from '../types/database.js';

export interface AuthSessionResult {
  token: string;
  refreshToken: string;
  expiresAt: number | null;
  user: Omit<AuthenticatedUser, 'accessToken'>;
}

export interface AvatarUploadInput {
  buffer: Buffer;
  mimetype: string;
  filename: string;
}

function toPublicUser(profile: Profile): Omit<AuthenticatedUser, 'accessToken'> {
  return {
    id: profile.id,
    email: profile.email,
    name: profile.name,
    role: profile.role,
    weeklyTargetHours: Number(profile.weekly_target_hours),
    avatarUrl: profile.avatar_url,
  };
}

const ALLOWED_AVATAR_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const authService = {
  async register(input: RegisterInput): Promise<AuthSessionResult> {
    const admin = getSupabaseAdmin();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { name: input.name },
      app_metadata: { role: 'employee' },
    });

    if (createError) {
      const msg = createError.message.toLowerCase();
      if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
        throw conflict('An account with this email already exists');
      }
      throw badRequest(createError.message);
    }

    if (!created.user) {
      throw internalError('Failed to create user account');
    }

    // Ensure profile row exists and matches the submitted name
    const { error: profileError } = await admin.from('profiles').upsert(
      {
        id: created.user.id,
        name: input.name,
        email: input.email,
        role: 'employee',
      },
      { onConflict: 'id' }
    );

    if (profileError) {
      throw internalError(`Failed to initialize user profile: ${profileError.message}`);
    }

    return authService.login({ email: input.email, password: input.password });
  },

  async login(input: LoginInput): Promise<AuthSessionResult> {
    const anon = createSupabaseAnonClient();
    const { data, error } = await anon.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });

    if (error || !data.session || !data.user) {
      throw unauthorized(error?.message || 'Invalid email or password');
    }

    const admin = getSupabaseAdmin();
    const { data: profile, error: profileErr } = await admin
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle<Profile>();

    if (profileErr) {
      throw internalError(`Failed to load profile: ${profileErr.message}`);
    }

    const resolvedProfile: Profile = profile ?? {
      id: data.user.id,
      name: (data.user.user_metadata?.name as string) || data.user.email || 'User',
      email: data.user.email ?? input.email,
      role: (data.user.app_metadata?.role as Profile['role']) || 'employee',
      weekly_target_hours: 40,
      avatar_url: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    return {
      token: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at ?? null,
      user: toPublicUser(resolvedProfile),
    };
  },

  async forgotPassword(input: ForgotPasswordInput): Promise<{ message: string }> {
    const anon = createSupabaseAnonClient();
    const env = getEnv();
    const { error } = await anon.auth.resetPasswordForEmail(input.email, {
      redirectTo: env.PASSWORD_RESET_REDIRECT_URL,
    });

    if (error) {
      throw badRequest(error.message);
    }

    return {
      message: 'If an account exists for that email, a password reset link has been sent.',
    };
  },

  async getMe(supabase: SupabaseClient, userId: string): Promise<Omit<AuthenticatedUser, 'accessToken'>> {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle<Profile>();

    if (error) {
      throw internalError(`Failed to load profile: ${error.message}`);
    }
    if (!profile) {
      throw notFound('Profile not found');
    }

    return toPublicUser(profile);
  },

  async uploadAvatar(
    supabase: SupabaseClient,
    userId: string,
    file: AvatarUploadInput
  ): Promise<{ avatarUrl: string; user: Omit<AuthenticatedUser, 'accessToken'> }> {
    const ext = ALLOWED_AVATAR_MIME[file.mimetype];
    if (!ext) {
      throw badRequest('Avatar must be a JPEG, PNG, or WebP image');
    }
    if (file.buffer.byteLength === 0) {
      throw badRequest('Uploaded avatar file is empty');
    }
    if (file.buffer.byteLength > 5 * 1024 * 1024) {
      throw badRequest('Avatar file must be 5 MB or smaller');
    }

    const storagePath = `${userId}/avatar.${ext}`;
    const admin = getSupabaseAdmin();

    const { error: uploadErr } = await admin.storage.from('avatars').upload(storagePath, file.buffer, {
      contentType: file.mimetype,
      upsert: true,
    });

    if (uploadErr) {
      throw internalError(`Failed to upload avatar: ${uploadErr.message}`);
    }

    const { data: publicUrlData } = admin.storage.from('avatars').getPublicUrl(storagePath);
    const avatarUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;

    const { data: updated, error: updateErr } = await supabase
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', userId)
      .select('*')
      .single<Profile>();

    if (updateErr || !updated) {
      throw internalError(`Failed to save avatar URL: ${updateErr?.message ?? 'unknown error'}`);
    }

    return {
      avatarUrl,
      user: toPublicUser(updated),
    };
  },

  async listBreakRules(supabase: SupabaseClient): Promise<BreakRule[]> {
    const { data, error } = await supabase
      .from('break_rules')
      .select('*')
      .order('min_work_minutes', { ascending: true });

    if (error) {
      throw internalError(`Failed to load break rules: ${error.message}`);
    }

    return (data ?? []) as BreakRule[];
  },

  async listEmployees(supabase: SupabaseClient): Promise<Omit<AuthenticatedUser, 'accessToken'>[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      throw internalError(`Failed to load employees: ${error.message}`);
    }

    return ((data ?? []) as Profile[]).map(toPublicUser);
  },
};

export type AuthService = typeof authService;
