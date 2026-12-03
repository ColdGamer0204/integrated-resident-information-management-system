/** Server configuration read from server/.env (see .env.example). */
export const config = {
  port: Number(process.env.PORT ?? 4000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  supabaseUrl: process.env.SUPABASE_URL ?? '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
};

export const isSupabaseConfigured = () => !!(config.supabaseUrl && config.supabaseServiceRoleKey);

/**
 * 'supabase' when keys are set; otherwise the DEVELOPMENT-ONLY demo sign-in.
 * Demo sign-in is never enabled when NODE_ENV=production.
 */
export const authMode = (): 'supabase' | 'demo' | 'disabled' =>
  isSupabaseConfigured() ? 'supabase' : process.env.NODE_ENV === 'production' ? 'disabled' : 'demo';
