import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = (import.meta.env?.VITE_SUPABASE_URL ?? '').trim();
const anonKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY ?? '').trim();

/** True when Supabase URL and anon key are configured in `.env`. */
export const isSupabaseConfigured = Boolean(url && anonKey);

/**
 * Shared browser Supabase client.
 * Null when env vars are omitted so the app stays 100% offline-first.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
