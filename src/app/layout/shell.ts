import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { ThemeService } from '../core/theme.service';
import { ROLE_LABEL } from '../core/models';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  exact?: boolean;
}

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="top">
      <a routerLink="/" class="brand">
        <span class="logo">פת"ן</span>
        <span class="muted small hide-sm">ניהול מחלקה</span>
      </a>
      <nav class="top-nav">
        @for (n of nav(); track n.path) {
          <a
            [routerLink]="n.path"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: !!n.exact }"
            >{{ n.label }}</a
          >
        }
      </nav>
      <div class="row user">
        <span class="small hide-sm">
          {{ auth.profile()?.full_name || auth.profile()?.email }}
          <span class="badge">{{ roleLabel() }}</span>
        </span>
        <button
          class="btn sm ghost icon-btn"
          (click)="theme.toggle()"
          [attr.aria-label]="theme.theme() === 'dark' ? 'מצב בהיר' : 'מצב כהה'"
          title="החלף ערכת צבע"
        >
          {{ theme.theme() === 'dark' ? '☀' : '☾' }}
        </button>
        <button class="btn sm ghost" (click)="logout()">יציאה</button>
      </div>
    </header>

    <main>
      <router-outlet />
    </main>

    <nav class="bottom-nav">
      @for (n of nav(); track n.path) {
        <a
          [routerLink]="n.path"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: !!n.exact }"
        >
          <span class="ic" aria-hidden="true">{{ n.icon }}</span>
          <span>{{ n.label }}</span>
        </a>
      }
    </nav>
  `,
  styles: `
    .top {
      position: sticky;
      top: 0;
      z-index: 50;
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 10px 16px;
      background: color-mix(in srgb, var(--bg) 88%, transparent);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--border);
    }
    .brand {
      display: flex;
      align-items: baseline;
      gap: 8px;
      text-decoration: none;
      color: var(--text);
    }
    .logo {
      font-weight: 800;
      font-size: 1.3rem;
      color: var(--accent);
      letter-spacing: 0.5px;
    }
    .top-nav {
      display: flex;
      gap: 4px;
      flex: 1;
    }
    .top-nav a {
      color: var(--muted);
      text-decoration: none;
      padding: 6px 12px;
      border-radius: 8px;
      font-weight: 600;
    }
    .top-nav a.active {
      color: var(--text);
      background: var(--card-2);
    }
    .user {
      margin-inline-start: auto;
    }
    .bottom-nav {
      display: none;
    }
    @media (max-width: 820px) {
      .top-nav,
      .hide-sm {
        display: none;
      }
      .bottom-nav {
        display: flex;
        position: fixed;
        bottom: 0;
        inset-inline: 0;
        z-index: 50;
        background: var(--bg-2);
        border-top: 1px solid var(--border);
        padding-bottom: env(safe-area-inset-bottom);
      }
      .bottom-nav a {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 8px 2px;
        font-size: 0.72rem;
        color: var(--muted);
        text-decoration: none;
        font-weight: 600;
      }
      .bottom-nav a.active {
        color: var(--accent);
      }
      .ic {
        font-size: 1.15rem;
        line-height: 1;
      }
    }
  `,
})
export class Shell {
  auth = inject(AuthService);
  theme = inject(ThemeService);
  private router = inject(Router);

  roleLabel = computed(() => {
    const r = this.auth.profile()?.role;
    return r ? ROLE_LABEL[r] : '';
  });

  nav = computed<NavItem[]>(() => {
    const items: NavItem[] = [
      { path: '/', label: 'ראשי', icon: '⌂', exact: true },
      { path: '/my-gear', label: 'הציוד שלי', icon: '🪖' },
      { path: '/shabtzak', label: 'שבצ"ק', icon: '🚙' },
      { path: '/equipment', label: 'החתמות', icon: '🎒' },
      { path: '/platoon', label: 'צהוב בעיניים', icon: '👁' },
      { path: '/soldiers', label: 'חיילים', icon: '👥' },
    ];
    if (this.auth.isAdmin()) items.push({ path: '/admin', label: 'ניהול', icon: '⚙' });
    return items;
  });

  async logout() {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
