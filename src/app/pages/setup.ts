import { Component } from '@angular/core';

@Component({
  selector: 'app-setup',
  template: `
    <div class="card auth" style="max-width:560px">
      <h1 class="logo">פת"ן</h1>
      <p class="sub">הגדרה ראשונית</p>
      <ol class="stack" style="padding-inline-start:20px;margin:0">
        <li>פתח פרויקט ב-<a href="https://supabase.com" target="_blank" rel="noopener">supabase.com</a> (חינם).</li>
        <li>SQL Editor ← הדבק את <code>supabase/schema.sql</code> ← Run.</li>
        <li>Project Settings ← API: העתק <b>Project URL</b> ו-<b>anon public key</b>.</li>
        <li>הדבק אותם ב-<code>src/app/config.ts</code>.</li>
      </ol>
      <p class="muted small">אל תכניס לקובץ את סיסמת מסד הנתונים או את מפתח ה-service_role.</p>
    </div>
  `,
  styleUrl: './auth-card.scss',
})
export class SetupPage {}
