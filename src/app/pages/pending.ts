import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-pending',
  template: `
    <div class="card auth">
      <h1 class="logo">פת"ן</h1>
      @if (!auth.loggedIn()) {
        <p class="sub">לא מחובר</p>
        <button class="btn primary" (click)="router.navigateByUrl('/login')">למסך כניסה</button>
      } @else if (auth.profile()?.status === 'blocked') {
        <div class="err">הגישה שלך למערכת נחסמה. פנה לאדמין.</div>
        <button class="btn" (click)="logout()">יציאה</button>
      } @else {
        <p class="sub">שלום {{ auth.profile()?.full_name }}</p>
        <div class="info">ההרשמה התקבלה. מחכה לאישור האדמין.</div>
        <button class="btn primary" (click)="refresh()" [disabled]="busy()">בדוק שוב</button>
        <button class="btn ghost" (click)="logout()">יציאה</button>
      }
    </div>
  `,
  styleUrl: './auth-card.scss',
})
export class PendingPage {
  auth = inject(AuthService);
  router = inject(Router);
  busy = signal(false);

  async refresh() {
    this.busy.set(true);
    await this.auth.loadProfile();
    this.busy.set(false);
    if (this.auth.isApproved()) await this.router.navigateByUrl('/');
  }

  async logout() {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
