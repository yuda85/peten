import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService, authErrorText } from '../core/auth.service';
import { SupabaseService } from '../core/supabase.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <form class="card auth" (ngSubmit)="submit()">
      <h1 class="logo">פת"ן</h1>
      <p class="sub">ניהול מחלקה</p>

      @if (firstRun()) {
        <p class="info">
          רישום אדמין ראשי – רק עם המייל שהוגדר כאדמין. כל השאר נכנסים עם קישור הזמנה.
        </p>
        <label class="field"><span>שם מלא</span>
          <input name="fn" [(ngModel)]="fullName" required autocomplete="name" />
        </label>
        <label class="field"><span>מספר אישי</span>
          <input name="pn" [(ngModel)]="personalNumber" inputmode="numeric" />
        </label>
      }

      <label class="field"><span>מייל</span>
        <input name="email" type="email" [(ngModel)]="email" required autocomplete="email" dir="ltr" />
      </label>
      <label class="field"><span>סיסמה</span>
        <input name="pw" type="password" [(ngModel)]="password" required
          [attr.autocomplete]="firstRun() ? 'new-password' : 'current-password'" dir="ltr" />
      </label>

      @if (error()) { <div class="err">{{ error() }}</div> }
      @if (info()) { <div class="info">{{ info() }}</div> }

      <button class="btn primary" type="submit" [disabled]="busy()">
        {{ firstRun() ? 'יצירת אדמין' : 'כניסה' }}
      </button>
      @if (firstRun()) {
        <button class="btn ghost sm" type="button" (click)="firstRun.set(false)">יש לי כבר משתמש – כניסה</button>
      } @else {
        <p class="muted small" style="text-align:center;margin:0">
          אין לך משתמש? בקש מהאדמין קישור הזמנה.
        </p>
      }
    </form>
  `,
  styleUrl: './auth-card.scss',
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private sb = inject(SupabaseService).client;

  email = '';
  password = '';
  fullName = '';
  personalNumber = '';
  busy = signal(false);
  error = signal('');
  info = signal('');
  firstRun = signal(false);

  constructor() {
    // Configured admin not registered yet -> show "create admin" form instead of login.
    void this.sb
      .rpc('admin_registered')
      .then(({ data, error }) => this.firstRun.set(!error && data === false));
  }

  async submit() {
    this.error.set('');
    this.info.set('');
    this.busy.set(true);
    try {
      if (this.firstRun()) {
        const hasSession = await this.auth.signUp(this.email.trim(), this.password, {
          full_name: this.fullName.trim(),
          personal_number: this.personalNumber.trim(),
        });
        if (!hasSession) {
          this.info.set('נשלח מייל אימות. אשר אותו ואז היכנס.');
          this.firstRun.set(false);
          return;
        }
      } else {
        await this.auth.signIn(this.email.trim(), this.password);
      }
      await this.router.navigateByUrl(this.auth.isApproved() ? '/' : '/pending');
    } catch (e) {
      this.error.set(authErrorText(e));
    } finally {
      this.busy.set(false);
    }
  }
}
