import { Injectable, computed, inject, signal } from '@angular/core';
import { Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { Profile } from './models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private sbs = inject(SupabaseService);
  private sb = this.sbs.client;

  readonly session = signal<Session | null>(null);
  readonly profile = signal<Profile | null>(null);
  readonly ready: Promise<void>;

  readonly loggedIn = computed(() => !!this.session());
  readonly isApproved = computed(() => this.profile()?.status === 'approved');
  readonly isAdmin = computed(() => this.isApproved() && this.profile()?.role === 'admin');
  readonly canEdit = computed(
    () => this.isApproved() && ['admin', 'commander'].includes(this.profile()?.role ?? ''),
  );

  constructor() {
    this.ready = this.init();
    this.sb.auth.onAuthStateChange((_event, session) => {
      // Do not await Supabase calls inside this callback (can deadlock) – defer.
      setTimeout(() => {
        this.session.set(session);
        void this.loadProfile();
      });
    });
  }

  private async init() {
    if (!this.sbs.configured) return;
    const { data } = await this.sb.auth.getSession();
    this.session.set(data.session);
    await this.loadProfile();
  }

  async loadProfile() {
    const uid = this.session()?.user.id;
    if (!uid) {
      this.profile.set(null);
      return;
    }
    const { data } = await this.sb.from('profiles').select('*').eq('id', uid).maybeSingle();
    this.profile.set((data as Profile) ?? null);
  }

  async signIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const { data } = await this.sb.auth.getSession();
    this.session.set(data.session);
    await this.loadProfile();
  }

  /** Returns true when a session exists immediately (email confirmation disabled). */
  async signUp(
    email: string,
    password: string,
    meta: { full_name: string; personal_number: string; invite?: string },
  ): Promise<boolean> {
    const redirect = location.origin + location.pathname;
    const { data, error } = await this.sb.auth.signUp({
      email,
      password,
      options: { data: meta, emailRedirectTo: redirect },
    });
    if (error) throw error;
    if (data.session) {
      this.session.set(data.session);
      await this.loadProfile();
      return true;
    }
    return false;
  }

  async signOut() {
    await this.sb.auth.signOut();
    this.session.set(null);
    this.profile.set(null);
  }
}

/** Map Supabase auth errors to Hebrew. */
export function authErrorText(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (/Invalid login credentials/i.test(msg)) return 'מייל או סיסמה שגויים';
  if (/Email not confirmed/i.test(msg)) return 'המייל עוד לא אומת – בדוק את תיבת הדואר';
  if (/already registered/i.test(msg)) return 'המייל כבר רשום במערכת';
  if (/Database error saving new user|INVALID_INVITE/i.test(msg))
    return 'קישור ההזמנה לא תקין, פג תוקף או כבר נוצל';
  if (/Password should be/i.test(msg)) return 'הסיסמה קצרה מדי (לפחות 6 תווים)';
  if (/rate limit/i.test(msg)) return 'יותר מדי ניסיונות, נסה שוב בעוד כמה דקות';
  return msg;
}
