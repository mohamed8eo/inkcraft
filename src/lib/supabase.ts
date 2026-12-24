import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { AuthUser } from '../types/studio';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function mapSupabaseUser(u: User): AuthUser {
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const avatarUrl =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    undefined;
  const fullName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    (typeof meta.user_name === 'string' && meta.user_name) ||
    (typeof meta.preferred_username === 'string' && meta.preferred_username) ||
    u.email?.split('@')[0] ||
    'User';
  const rawProvider = u.app_metadata?.provider;
  const provider: AuthUser['provider'] =
    rawProvider === 'google' || rawProvider === 'github' || rawProvider === 'email'
      ? rawProvider
      : 'email';

  return {
    id: u.id,
    email: u.email ?? '',
    name: fullName,
    avatarUrl,
    provider,
  };
}
