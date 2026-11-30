// Copy to config.values.ts (gitignored) and fill from Supabase -> Settings -> API Keys.
// Use the *publishable* key only. Never the secret / service_role key or DB password.
export const SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_...';
