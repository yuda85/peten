import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService, authErrorText } from '../core/auth.service';
import { SupabaseService } from '../core/supabase.service';

@Component({
  selector: 'app-join',
  imports: [FormsModule],
  template: `
    <form class="card auth" (ngSubmit)="submit()">
      <h1 class="logo">פת"ן</h1>
      <p class="sub">הצטרפות למערכת</p>

      @switch (state()) {
        @case ('checking') { <p class="muted">בודק הזמנה...</p> }
        @case ('invalid') {
          <div class="err">קישור ההזמנה לא תקין, פג תוקף או כבר נוצל. בקש קישור חדש מהאדמין.</div>
        }
        @case ('sent') {
          <div class="info">נשלח מייל אימות. אחרי האישור היכנס – האדמין יאשר אותך.</div>
          <button class="btn" type="button" (click)="goLogin()">למסך כניסה</button>
        }
        @default {
          <label class="field"><span>שם מלא</span>
            <input name="fn" [(ngModel)]="fullName" required autocomplete="name" />
          </label>
          <label class="field"><span>מספר אישי</span>
            <input name="pn" [(ngModel)]="personalNumber" required inputmode="numeric" />
          </label>
          <label class="field"><span>מייל</span>
            <input name="email" type="email" [(ngModel)]="email" required autocomplete="email" dir="ltr" />
          </label>
          <label class="field"><span>סיסמה (לפחות 6 תווים)</span>
            <input name="pw" type="password" [(ngModel)]="password" required minlength="6"
              autocomplete="new-password" dir="ltr" />
          </label>
          @if (error()) { <div class="err">{{ error() }}</div> }
          <button class="btn primary" type="submit" [disabled]="busy()">הרשמה</button>
        }
      }
    </form>
  `,
  styleUrl: './auth-card.scss',
})
export class JoinPage implements OnInit {
  readonly token = input.required<string>();

  private auth = inject(AuthService);
  private router = inject(Router);
  private sb = inject(SupabaseService).client;

  state = signal<'checking' | 'invalid' | 'form' | 'sent'>('checking');
  busy = signal(false);
  error = signal('');
  fullName = '';
  personalNumber = '';
  email = '';
  password = '';

  async ngOnInit() {
    const { data, error } = await this.sb.rpc('invite_is_valid', { p_token: this.token() });
    this.state.set(!error && data === true ? 'form' : 'invalid');
  }

  async submit() {
    if (!this.fullName.trim() || !this.personalNumber.trim()) {
      this.error.set('יש למלא שם מלא ומספר אישי');
      return;
    }
    this.error.set('');
    this.busy.set(true);
    try {
      // Sign out any existing session first so the new account is the active one.
      if (this.auth.loggedIn()) await this.auth.signOut();
      const hasSession = await this.auth.signUp(this.email.trim(), this.password, {
        full_name: this.fullName.trim(),
        personal_number: this.personalNumber.trim(),
        invite: this.token(),
      });
      if (hasSession) await this.router.navigateByUrl('/pending');
      else this.state.set('sent');
    } catch (e) {
      this.error.set(authErrorText(e));
    } finally {
      this.busy.set(false);
    }
  }

  goLogin() {
    void this.router.navigateByUrl('/login');
  }
}
