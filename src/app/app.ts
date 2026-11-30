import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastService } from './core/toast.service';
import { ThemeService } from './core/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <router-outlet />
    <div class="toasts" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div class="toast" [class]="t.kind" (click)="toast.dismiss(t.id)">{{ t.text }}</div>
      }
    </div>
  `,
  styles: `
    .toasts {
      position: fixed;
      inset-inline: 0;
      bottom: 84px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      pointer-events: none;
      z-index: 1000;
      padding: 0 16px;
    }
    .toast {
      pointer-events: auto;
      max-width: 520px;
      width: 100%;
      background: var(--card-2);
      border: 1px solid var(--border);
      border-inline-start: 4px solid var(--accent);
      border-radius: 10px;
      padding: 10px 14px;
      box-shadow: var(--shadow);
      cursor: pointer;
      font-weight: 500;
    }
    .toast.ok { border-inline-start-color: var(--ok); }
    .toast.error { border-inline-start-color: var(--bad); }
  `,
})
export class App {
  toast = inject(ToastService);
  // instantiate so the saved theme applies on load
  private theme = inject(ThemeService);
}
