import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { useDb } from '../core/db';
import { AuthService } from '../core/auth.service';
import { PLATOON_STATUS_LABEL, PlatoonItem, PlatoonStatus } from '../core/models';
import { copyText, formatDate, formatDateTime, openWhatsapp } from '../core/share';

const STATUS_ICON: Record<PlatoonStatus, string> = { ok: '✅', missing: '❌', faulty: '⚠️' };

@Component({
  selector: 'app-platoon',
  imports: [FormsModule],
  template: `
    <div class="page">
      <div class="page-head">
        <h1>צהוב בעיניים</h1>
        <div class="row">
          @if (auth.canEdit()) {
            <button class="btn" (click)="checkAll()">✓ בדקתי הכל</button>
          }
          <button class="btn" (click)="copy()">העתק דוח</button>
          <button class="btn wa" (click)="share()">וואטסאפ</button>
        </div>
      </div>

      <div class="grid stats">
        <div class="card stat"><span class="muted small">סה"כ פריטים</span><b>{{ items().length }}</b></div>
        <div class="card stat"><span class="muted small">תקין</span><b style="color:var(--ok)">{{ count('ok') }}</b></div>
        <div class="card stat"><span class="muted small">חסר</span><b style="color:var(--bad)">{{ count('missing') }}</b></div>
        <div class="card stat"><span class="muted small">תקול</span><b style="color:var(--warn)">{{ count('faulty') }}</b></div>
      </div>

      <div class="row" style="margin:12px 0">
        <input style="flex:1 1 200px" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="חיפוש..." />
        <select style="flex:0 0 140px" [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event)">
          <option value="">כל הסטטוסים</option>
          @for (s of statuses; track s) { <option [value]="s">{{ label[s] }}</option> }
        </select>
      </div>

      @if (auth.canEdit()) {
        <div class="card row" style="margin-bottom:12px">
          <input style="flex:2 1 160px" [(ngModel)]="newItem.name" placeholder='פריט חדש (למשל: אמרל"ם)' (keyup.enter)="add()" />
          <input style="flex:1 1 110px" [(ngModel)]="newItem.category" placeholder="קטגוריה" />
          <input style="flex:1 1 110px" [(ngModel)]="newItem.serial" placeholder="מס' צ'" dir="ltr" />
          <input type="number" min="1" style="width:76px" [(ngModel)]="newItem.quantity" title="כמות" />
          <button class="btn primary" (click)="add()">הוסף</button>
        </div>
      }

      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>פריט</th><th>קטגוריה</th><th>מס' צ'</th><th>כמות</th><th>סטטוס</th><th>אצל / מיקום</th><th>הערות</th><th>נבדק</th><th></th></tr>
          </thead>
          <tbody>
            @for (it of filtered(); track it.id) {
              <tr [class]="'st-' + it.status">
                @if (auth.canEdit()) {
                  <td><input [ngModel]="it.name" (change)="patch(it, { name: val($event) })" /></td>
                  <td><input style="min-width:90px" [ngModel]="it.category" (change)="patch(it, { category: val($event) })" /></td>
                  <td><input style="min-width:90px" [ngModel]="it.serial" dir="ltr" (change)="patch(it, { serial: val($event) })" /></td>
                  <td><input type="number" min="0" style="width:70px" [ngModel]="it.quantity" (change)="patch(it, { quantity: num($event) })" /></td>
                  <td>
                    <select class="status" [ngModel]="it.status" (ngModelChange)="patch(it, { status: $event })">
                      @for (s of statuses; track s) { <option [value]="s">{{ label[s] }}</option> }
                    </select>
                  </td>
                  <td><input style="min-width:110px" [ngModel]="it.holder" (change)="patch(it, { holder: val($event) })" /></td>
                  <td><input style="min-width:120px" [ngModel]="it.notes" (change)="patch(it, { notes: val($event) })" /></td>
                  <td class="small nowrap">
                    <button class="btn sm" (click)="check(it)" title="סמן נבדק עכשיו">✓</button>
                    <span class="muted">{{ fmtDT(it.checked_at) }}</span>
                  </td>
                  <td><button class="btn sm ghost danger icon-btn" (click)="remove(it)" title="מחק">✕</button></td>
                } @else {
                  <td><b>{{ it.name }}</b></td>
                  <td class="muted">{{ it.category }}</td>
                  <td class="num">{{ it.serial }}</td>
                  <td class="num">{{ it.quantity }}</td>
                  <td><span class="badge" [class.ok]="it.status === 'ok'" [class.bad]="it.status === 'missing'" [class.warn]="it.status === 'faulty'">{{ label[it.status] }}</span></td>
                  <td>{{ it.holder }}</td>
                  <td>{{ it.notes }}</td>
                  <td class="small muted">{{ fmtDT(it.checked_at) }}</td>
                  <td></td>
                }
              </tr>
            } @empty {
              <tr><td colspan="9" class="empty">אין פריטים</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: `
    .stats { grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); }
    .nowrap { white-space: nowrap; }
    tr.st-missing td:first-child { box-shadow: inset -4px 0 0 var(--bad); }
    tr.st-faulty td:first-child { box-shadow: inset -4px 0 0 var(--warn); }
    tr.st-ok td:first-child { box-shadow: inset -4px 0 0 var(--ok); }
    tr.st-missing select.status { color: var(--bad); font-weight: 700; }
    tr.st-faulty select.status { color: var(--warn); font-weight: 700; }
    tr.st-ok select.status { color: var(--ok); font-weight: 700; }
  `,
})
export class PlatoonPage implements OnInit {
  private db = useDb();
  auth = inject(AuthService);
  label = PLATOON_STATUS_LABEL;
  statuses: PlatoonStatus[] = ['ok', 'missing', 'faulty'];
  fmtDT = formatDateTime;

  items = signal<PlatoonItem[]>([]);
  q = signal('');
  statusFilter = signal<PlatoonStatus | ''>('');
  newItem = { name: '', category: '', serial: '', quantity: 1 };

  filtered = computed(() => {
    const q = this.q().trim();
    const st = this.statusFilter();
    return this.items().filter(
      (i) =>
        (!st || i.status === st) &&
        (!q || [i.name, i.category, i.serial, i.holder].some((f) => f.includes(q))),
    );
  });

  count(s: PlatoonStatus) {
    return this.items().filter((i) => i.status === s).length;
  }

  val(e: Event) {
    return (e.target as HTMLInputElement).value;
  }
  num(e: Event) {
    const n = (e.target as HTMLInputElement).valueAsNumber;
    return Number.isFinite(n) ? n : 0;
  }

  async ngOnInit() {
    const d = await this.db.run(
      this.db.sb.from('platoon_equipment').select('*').order('sort').order('name'),
    );
    if (d) this.items.set(d as PlatoonItem[]);
  }

  async add() {
    const name = this.newItem.name.trim();
    if (!name) return;
    const sort = Math.max(0, ...this.items().map((i) => i.sort)) + 1;
    const d = await this.db.run(
      this.db.sb
        .from('platoon_equipment')
        .insert({ ...this.newItem, name, category: this.newItem.category.trim() || 'כללי', sort })
        .select()
        .single(),
      'נוסף',
    );
    if (d) {
      this.items.update((l) => [...l, d as PlatoonItem]);
      this.newItem = { name: '', category: this.newItem.category, serial: '', quantity: 1 };
    }
  }

  async patch(it: PlatoonItem, changes: Partial<PlatoonItem>) {
    const full = { ...changes, updated_at: new Date().toISOString() };
    const ok = await this.db.run(
      this.db.sb.from('platoon_equipment').update(full).eq('id', it.id).select(),
    );
    if (ok) this.items.update((l) => l.map((x) => (x.id === it.id ? { ...x, ...full } : x)));
  }

  check(it: PlatoonItem) {
    void this.patch(it, { checked_at: new Date().toISOString() });
  }

  async checkAll() {
    if (!confirm('לסמן את כל הפריטים כנבדקו עכשיו?')) return;
    const now = new Date().toISOString();
    const ok = await this.db.run(
      this.db.sb
        .from('platoon_equipment')
        .update({ checked_at: now })
        .in('id', this.items().map((i) => i.id))
        .select(),
      'סומן כנבדק',
    );
    if (ok) this.items.update((l) => l.map((x) => ({ ...x, checked_at: now })));
  }

  async remove(it: PlatoonItem) {
    if (!confirm(`למחוק את "${it.name}"?`)) return;
    const ok = await this.db.run(this.db.sb.from('platoon_equipment').delete().eq('id', it.id).select());
    if (ok) this.items.update((l) => l.filter((x) => x.id !== it.id));
  }

  private text() {
    const lines = [`*צהוב בעיניים – ${formatDate(new Date().toISOString())}*`];
    lines.push(`✅ תקין: ${this.count('ok')} | ❌ חסר: ${this.count('missing')} | ⚠️ תקול: ${this.count('faulty')}`);
    const byCat = new Map<string, PlatoonItem[]>();
    for (const i of this.items()) byCat.set(i.category, [...(byCat.get(i.category) ?? []), i]);
    for (const [cat, list] of byCat) {
      lines.push('', `*${cat}*`);
      for (const i of list) {
        const extra = [i.quantity > 1 ? `×${i.quantity}` : '', i.serial ? `צ' ${i.serial}` : '', i.holder ? `אצל ${i.holder}` : '', i.notes]
          .filter(Boolean)
          .join(' · ');
        lines.push(`${STATUS_ICON[i.status]} ${i.name}${extra ? ' – ' + extra : ''}`);
      }
    }
    return lines.join('\n');
  }

  async copy() {
    if (await copyText(this.text())) this.db.toast.ok('הדוח הועתק');
  }
  share() {
    openWhatsapp(this.text());
  }
}
