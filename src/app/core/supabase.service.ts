import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from '../config';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly configured = isConfigured();
  readonly client: SupabaseClient = createClient(
    SUPABASE_URL || 'http://localhost:54321',
    SUPABASE_ANON_KEY || 'not-configured',
    { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
  );
}
