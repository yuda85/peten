// Supabase connection. The anon key is PUBLIC by design (safe in the browser);
// data is protected by Row Level Security in supabase/schema.sql.
// Fill these from Supabase Dashboard -> Project Settings -> API.
// NEVER put the database password or the service_role key here.
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

export const isConfigured = () => !!SUPABASE_URL && !!SUPABASE_ANON_KEY;
