import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { useDb } from '../core/db';
import { AuthService } from '../core/auth.service';
import { Soldier } from '../core/models';

type Draft = Omit<Soldier, 'id'> & { id?: string };

const emptyDraft = (): Draft => ({
  full_name: '',
  personal_number: '',
  phone: '',
  position: '',
  notes: '',
  active: true,
});

/** Parse pasted lines: "שם מלא, מספר אישי[, טלפון][, תפקיד]" – comma, tab or "-" separated. */
export function parseSoldierLines(text: string): Draft[] {
  const out: Draft[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let parts = line.split(/\t|,|;/).map((s) => s.trim());
    if (parts.length < 2) {
      // "ישראל ישראלי 1234567" – take the first long digit run as the personal number
      // Headers like "כלי צ-155 | 11 יושבים" or "סה"כ 14 אנשים" have no 5+ digit run and are skipped.
      const m = line.match(/^(.*?)\s*[-–]?\s*(\d{5,9})\s*(.*)$/);
      if (!m) continue;
      const before = m[1].trim().replace(/^[•*\-–\d.)\s]+/, '');
      const after = m[3].trim();
      // "1234567 ישראל ישראלי" (number first, as in a shabtzak paste) vs "ישראל ישראלי 1234567 [טלפון]"
      parts = before ? [before, m[2], after] : [after, m[2]];
    }
    // allow "number, name" order too
    if (/^\d+$/.test(parts[0]) && !/^\d+$/.test(parts[1])) [parts[0], parts[1]] = [parts[1], parts[0]];
    const [full_name, personal_number, phone = '', position = ''] = parts;
    if (!full_name || !personal_number) continue;
    out.push({ ...emptyDraft(), full_name, personal_number, phone, position });
  }
  return out;
}

@Component({
  selector: 'app-soldiers',
  imports: [FormsModule],
  template: `
    <div class="page">
      <div class="page-head">
        <h1>חיילים <span class="muted small">({{ activeCount() }} פעילים)</span></h1>
        @if (auth.canEdit()) {
          <div class="row">
            <button class="btn" (click)="showImport.set(!showImport())">ייבוא רשימה</button>
            <button class="btn primary" (click)="edit(null)">+ חייל</button>
          </div>
        }
      </div>

      @if (showImport()) {
        <div class="card stack" style="margin-bottom:14px">
          <h2>ייבוא חיילים</h2>
          <p class="muted small" style="margin:0">
            שורה לכל חייל: <b>שם מלא, מספר אישי, טלפון, תפקיד</b> (טלפון ותפקיד לא חובה).
            אפשר להדביק ישר מאקסל, או שבצ"ק מוואטסאפ (שורות "מספר אישי שם"). מספר אישי קיים יעודכן.
          </p>
          <textarea [(ngModel)]="importText" rows="8" placeholder="ישראל ישראלי, 1234567, 0501234567, נהג"></textarea>
          <div class="row">
            <button class="btn primary" (click)="doImport()" [disabled]="busy()">ייבא {{ preview().length }} חיילים</button>
            <button class="btn ghost" (click)="showImport.set(false)">ביטול</button>
          </div>
        </div>
      }

      @if (draft(); as d) {
        <div class="card stack" style="margin-bottom:14px">
          <h2>{{ d.id ? 'עריכת חייל' : 'חייל חדש' }}</h2>
          <div class="grid">
            <label class="field"><span>שם מלא</span><input [(ngModel)]="d.full_name" /></label>
            <label class="field"><span>מספר אישי</span><input [(ngModel)]="d.personal_number" inputmode="numeric" /></label>
            <label class="field"><span>טלפון</span><input [(ngModel)]="d.phone" inputmode="tel" dir="ltr" /></label>
            <label class="field"><span>תפקיד</span><input [(ngModel)]="d.position" /></label>
          </div>
          <label class="field"><span>הערות</span><input [(ngModel)]="d.notes" /></label>
          <label class="row"><input type="checkbox" [(ngModel)]="d.active" /> במילואים כרגע (פעיל) – לא פעיל לא יופיע בשבצ"ק ובהחתמות</label>
          <div class="row">
            <button class="btn primary" (click)="save(d)" [disabled]="busy()">שמור</button>
            <button class="btn ghost" (click)="draft.set(null)">ביטול</button>
            @if (d.id) { <button class="btn danger" style="margin-inline-start:auto" (click)="remove(d)">מחק</button> }
          </div>
        </div>
      }

      <div class="tabs">
        <button [class.active]="show() === 'active'" (click)="show.set('active')">במילואים ({{ activeCount() }})</button>
        <button [class.active]="show() === 'inactive'" (click)="show.set('inactive')">לא פעילים ({{ soldiers().length - activeCount() }})</button>
        <button [class.active]="show() === 'all'" (click)="show.set('all')">כולם ({{ soldiers().length }})</button>
      </div>

      <input class="search" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="חיפוש לפי שם / מ״א / תפקיד" />

      <div class="table-wrap" style="margin-top:10px">
        <table>
          <thead><tr><th>#</th><th>שם מלא</th><th>מספר אישי</th><th>תפקיד</th><th>טלפון</th><th>במילואים</th><th></th></tr></thead>
          <tbody>
            @for (s of filtered(); track s.id; let i = $index) {
              <tr [style.opacity]="s.active ? 1 : 0.55">
                <td class="muted">{{ i + 1 }}</td>
                <td>{{ s.full_name }}</td>
                <td class="num">{{ s.personal_number }}</td>
                <td>{{ s.position }}</td>
                <td class="num">
                  @if (s.phone) { <a [href]="'tel:' + s.phone">{{ s.phone }}</a> }
                </td>
                <td>
                  @if (auth.canEdit()) {
                    <button class="btn sm" [class.primary]="s.active" (click)="toggleActive(s)"
                      [title]="s.active ? 'לחץ להוצאה מהמילואים' : 'לחץ להחזרה למילואים'">
                      {{ s.active ? 'פעיל' : 'לא פעיל' }}
                    </button>
                  } @else {
                    <span class="badge" [class.ok]="s.active">{{ s.active ? 'פעיל' : 'לא פעיל' }}</span>
                  }
                </td>
                <td>@if (auth.canEdit()) { <button class="btn sm ghost" (click)="edit(s)">עריכה</button> }</td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="empty">אין חיילים עדיין{{ auth.canEdit() ? ' – לחץ "ייבוא רשימה"' : '' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class SoldiersPage implements OnInit {
  private db = useDb();
  auth = inject(AuthService);

  soldiers = signal<Soldier[]>([]);
  q = signal('');
  draft = signal<Draft | null>(null);
  showImport = signal(false);
  busy = signal(false);
  importText = '';

  show = signal<'active' | 'inactive' | 'all'>('active');
  activeCount = computed(() => this.soldiers().filter((s) => s.active).length);
  filtered = computed(() => {
    const q = this.q().trim();
    const show = this.show();
    const list = this.soldiers().filter((s) => show === 'all' || s.active === (show === 'active'));
    if (!q) return list;
    return list.filter((s) =>
      [s.full_name, s.personal_number, s.position].some((f) => f.includes(q)),
    );
  });
  preview = () => parseSoldierLines(this.importText);

  async ngOnInit() {
    await this.load();
  }

  async load() {
    const d = await this.db.run(this.db.sb.from('soldiers').select('*').order('full_name'));
    if (d) this.soldiers.set(d as Soldier[]);
  }

  edit(s: Soldier | null) {
    this.draft.set(s ? { ...s } : emptyDraft());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async save(d: Draft) {
    if (!d.full_name.trim() || !d.personal_number.trim()) {
      this.db.toast.error('שם ומספר אישי חובה');
      return;
    }
    this.busy.set(true);
    const row = { ...d, full_name: d.full_name.trim(), personal_number: d.personal_number.trim() };
    const q = d.id
      ? this.db.sb.from('soldiers').update(row).eq('id', d.id).select()
      : this.db.sb.from('soldiers').insert(row).select();
    const ok = await this.db.run(q, 'נשמר');
    this.busy.set(false);
    if (ok) {
      this.draft.set(null);
      await this.load();
    }
  }

  async toggleActive(s: Soldier) {
    const active = !s.active;
    const ok = await this.db.run(
      this.db.sb.from('soldiers').update({ active }).eq('id', s.id).select(),
      active ? `${s.full_name} חזר למילואים` : `${s.full_name} סומן לא פעיל`,
    );
    if (ok) this.soldiers.update((l) => l.map((x) => (x.id === s.id ? { ...x, active } : x)));
  }

  async remove(d: Draft) {
    if (!d.id || !confirm(`למחוק את ${d.full_name}? גם ההחתמות שלו יימחקו.`)) return;
    const ok = await this.db.run(this.db.sb.from('soldiers').delete().eq('id', d.id).select(), 'נמחק');
    if (ok) {
      this.draft.set(null);
      await this.load();
    }
  }

  async doImport() {
    // Don't send `active`: re-importing must not flip a soldier back to active (DB default is true for new rows).
    const rows = this.preview().map(({ active: _a, ...r }) => r);
    if (!rows.length) {
      this.db.toast.error('לא זוהו שורות תקינות');
      return;
    }
    this.busy.set(true);
    const ok = await this.db.run(
      this.db.sb.from('soldiers').upsert(rows, { onConflict: 'personal_number' }).select(),
      `יובאו ${rows.length} חיילים`,
    );
    this.busy.set(false);
    if (ok) {
      this.importText = '';
      this.showImport.set(false);
      await this.load();
    }
  }
}
