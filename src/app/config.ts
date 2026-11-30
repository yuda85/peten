// Supabase connection values live in config.values.ts (gitignored locally,
// generated from GitHub repository secrets in the deploy workflow).
// Data is protected by Row Level Security in supabase/schema.sql.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.values';

export { SUPABASE_ANON_KEY, SUPABASE_URL };

export const isConfigured = () =>
  /^https:\/\/.+\.supabase\.co/.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20 && !SUPABASE_ANON_KEY.endsWith('...');
