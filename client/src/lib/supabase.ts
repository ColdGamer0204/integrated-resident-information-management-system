import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Opened from an invitation or password-reset email (read before Supabase clears the link): the user must choose a password. */
export const openedFromPasswordLink = /type=(invite|recovery)/.test(window.location.hash);

export const isSupabaseConfigured = !!(url && anonKey);

/** Browser client — used for sign-in/session only. All record access goes through the IRIMS server. */
export const supabase: SupabaseClient | null = isSupabaseConfigured ? createClient(url!, anonKey!) : null;
