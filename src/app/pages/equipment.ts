import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { useDb } from '../core/db';
import { AuthService } from '../core/auth.service';
import { EquipmentItem, Signing, Soldier } from '../core/models';
import { copyText, formatDate, openWhatsapp } from '../core/share';

type Tab = 'soldier' | 'matrix' | 'missing' | 'catalog';

@Component({
  selector: 'app-equipment',
  imports: [FormsModule],
  template: `
    <div class="page">
      <div class="page-head"><h1>החתמות ציוד</h1></div>

      <div class="tabs">
        <button [class.active]="tab() === 'soldier'" (click)="tab.set('soldier')">לפי חייל</button>
        <button [class.active]="tab() === 'matrix'" (click)="tab.set('matrix')">טבלה מרוכזת</button>
        <button [class.active]="tab() === 'missing'" (click)="tab.set('missing')">
          חוסרים @if (totalMissing()) { <span class="badge bad">{{ totalMissing() }}</span> }
        </button>
        <button [class.active]="tab() === 'catalog'" (click)="tab.set('catalog')">רשימת ציוד</button>
      </div>

      @switch (tab()) {
        <!-- ================= Per soldier ================= -->
        @case ('soldier') {
          <label class="field" style="max-width:420px;margin-bottom:12px"><span>בחר חייל</span>
            <select [ngModel]="selectedId()" (ngModelChange)="selectedId.set($event)">
              <option [ngValue]="null">—</option>
              @for (s of activeSoldiers(); track s.id) {
                <option [ngValue]="s.id">{{ s.full_name }} ({{ s.personal_number }})
                  {{ missingFor(s.id).length ? '– חסר ' + missingFor(s.id).length : '✓' }}</option>
              }
            </select>
          </label>

          @if (selected(); as s) {
            <div class="row" style="margin-bottom:10px">
              <h2 style="margin:0">{{ s.full_name }}</h2>
              <span class="num muted">{{ s.personal_number }}</span>
              @if (missingFor(s.id).length) {
                <span class="badge bad">חסרים {{ missingFor(s.id).length }} פריטי בסיס</span>
              } @else { <span class="badge ok">ציוד בסיס מלא</span> }
              <span class="grow"></span>
              <button class="btn sm" (click)="copySoldier(s)">העתק</button>
              <button class="btn sm wa" (click)="shareSoldier(s)">וואטסאפ</button>
            </div>

            <div class="table-wrap">
              <table>
                <thead><tr><th>פריט</th><th>קטגוריה</th><th>נדרש</th><th>חתום</th><th>מס' צ' / סריאלי</th><th>הערות</th><th></th></tr></thead>
                <tbody>
                  @for (it of items(); track it.id) {
                    @let sg = signing(s.id, it.id);
                    @let qty = sg?.quantity ?? 0;
                    <tr>
                      <td>
                        {{ it.name }}
                        @if (!it.is_basic) { <span class="badge">נוסף</span> }
                      </td>
                      <td class="muted small">{{ it.category }}</td>
                      <td class="num">{{ it.is_basic ? it.required_qty : '—' }}</td>
                      <td>
                        @if (auth.canEdit()) {
                          <input type="number" min="0" style="width:70px" [ngModel]="qty"
                            (change)="setQty(s.id, it, $any($event.target).valueAsNumber)" />
                        } @else { <span class="num">{{ qty }}</span> }
                      </td>
                      <td>
                        @if (auth.canEdit()) {
                          <input [ngModel]="sg?.serial ?? ''" [disabled]="!sg" dir="ltr"
                            (change)="patch(sg!, { serial: $any($event.target).value })" />
                        } @else { <span class="num">{{ sg?.serial }}</span> }
                      </td>
                      <td>
                        @if (auth.canEdit()) {
                          <input [ngModel]="sg?.notes ?? ''" [disabled]="!sg"
                            (change)="patch(sg!, { notes: $any($event.target).value })" />
                        } @else { {{ sg?.notes }} }
                      </td>
                      <td>
                        @if (it.is_basic && qty < it.required_qty) {
                          <span class="badge bad">חסר {{ it.required_qty - qty }}</span>
                        } @else if (qty > 0) {
                          <span class="badge ok" [title]="'נחתם ' + fmtD(sg!.signed_at)">✓</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="empty card">בחר חייל כדי לראות על מה הוא חתום ומה חסר לו</div>
          }
        }

        <!-- ================= Matrix ================= -->
        @case ('matrix') {
          <p class="muted small">ירוק = חתום על הכמות הנדרשת, אדום = חסר. {{ auth.canEdit() ? 'לחיצה על תא מחתימה/מבטלת כמות נדרשת.' : '' }}</p>
          <div class="table-wrap matrix">
            <table>
              <thead>
                <tr>
                  <th class="sticky-col">חייל</th>
                  @for (it of basicItems(); track it.id) { <th class="vert"><span>{{ it.name }}</span></th> }
                  <th>חסר</th>
                </tr>
              </thead>
              <tbody>
                @for (s of activeSoldiers(); track s.id) {
                  <tr>
                    <td class="sticky-col">
                      <a href="" (click)="$event.preventDefault(); openSoldier(s.id)">{{ s.full_name }}</a>
                    </td>
                    @for (it of basicItems(); track it.id) {
                      @let q = signing(s.id, it.id)?.quantity ?? 0;
                      <td class="cell" [class.have]="q >= it.required_qty" [class.miss]="q < it.required_qty"
                        [class.click]="auth.canEdit()" (click)="toggleCell(s.id, it)"
                        [title]="it.name + ': ' + q + '/' + it.required_qty">
                        {{ q >= it.required_qty ? '✓' : (q > 0 ? q : '✗') }}
                      </td>
                    }
                    <td class="num">
                      @if (missingFor(s.id).length) { <span class="badge bad">{{ missingFor(s.id).length }}</span> }
                      @else { <span class="badge ok">0</span> }
                    </td>
                  </tr>
                } @empty {
                  <tr><td [attr.colspan]="basicItems().length + 2" class="empty">אין חיילים</td></tr>
                }
              </tbody>
            </table>
          </div>
        }

        <!-- ================= Missing ================= -->
        @case ('missing') {
          <div class="row" style="margin-bottom:12px">
            <span class="muted">{{ soldiersWithMissing().length }} חיילים עם חוסרים, סה"כ {{ totalMissing() }} פריטים</span>
            <span class="grow"></span>
            <button class="btn sm" (click)="copyMissing()">העתק דוח</button>
            <button class="btn sm wa" (click)="shareMissing()">וואטסאפ</button>
          </div>

          <h3>לפי פריט</h3>
          <div class="grid" style="margin-bottom:16px">
            @for (row of missingByItem(); track row.item.id) {
              <div class="card">
                <div class="row spread"><b>{{ row.item.name }}</b><span class="badge bad">{{ row.soldiers.length }}</span></div>
                <div class="small muted">{{ row.names }}</div>
              </div>
            } @empty { <div class="empty card">אין חוסרים 🎉</div> }
          </div>

          <h3>לפי חייל</h3>
          <div class="grid">
            @for (s of soldiersWithMissing(); track s.id) {
              <div class="card">
                <div class="row spread">
                  <a href="" (click)="$event.preventDefault(); openSoldier(s.id)"><b>{{ s.full_name }}</b></a>
                  <span class="num muted small">{{ s.personal_number }}</span>
                </div>
                <div class="row" style="margin-top:6px">
                  @for (m of missingFor(s.id); track m.item.id) {
                    <span class="badge bad">{{ m.item.name }}{{ m.missing > 1 ? ' ×' + m.missing : '' }}</span>
                  }
                </div>
              </div>
            }
          </div>
        }

        <!-- ================= Catalog ================= -->
        @case ('catalog') {
          <p class="muted small">
            "ציוד בסיס" = מה שכל חייל צריך. פריט שאינו בסיס מופיע רק אצל מי שחתום עליו.
          </p>
          @if (auth.canEdit()) {
            <div class="card row" style="margin-bottom:12px">
              <input class="grow" style="flex:2 1 160px" [(ngModel)]="newItem.name" placeholder="שם פריט" />
              <input style="flex:1 1 100px" [(ngModel)]="newItem.category" placeholder="קטגוריה" />
              <input type="number" min="1" style="width:80px" [(ngModel)]="newItem.required_qty" title="כמות נדרשת" />
              <label class="row small"><input type="checkbox" [(ngModel)]="newItem.is_basic" /> ציוד בסיס</label>
              <button class="btn primary" (click)="addItem()">הוסף</button>
            </div>
          }
          <div class="table-wrap">
            <table>
              <thead><tr><th>פריט</th><th>קטגוריה</th><th>כמות נדרשת</th><th>ציוד בסיס</th><th>סדר</th><th></th></tr></thead>
              <tbody>
                @for (it of items(); track it.id) {
                  <tr>
                    @if (auth.canEdit()) {
                      <td><input [ngModel]="it.name" (change)="patchItem(it, { name: $any($event.target).value })" /></td>
                      <td><input [ngModel]="it.category" (change)="patchItem(it, { category: $any($event.target).value })" /></td>
                      <td><input type="number" min="1" style="width:80px" [ngModel]="it.required_qty"
                        (change)="patchItem(it, { required_qty: $any($event.target).valueAsNumber || 1 })" /></td>
                      <td><input type="checkbox" [ngModel]="it.is_basic" (ngModelChange)="patchItem(it, { is_basic: $event })" /></td>
                      <td><input type="number" style="width:70px" [ngModel]="it.sort"
                        (change)="patchItem(it, { sort: $any($event.target).valueAsNumber || 0 })" /></td>
                      <td><button class="btn sm ghost danger" (click)="deleteItem(it)">מחק</button></td>
                    } @else {
                      <td>{{ it.name }}</td><td>{{ it.category }}</td><td class="num">{{ it.required_qty }}</td>
                      <td>{{ it.is_basic ? '✓' : '' }}</td><td class="num">{{ it.sort }}</td><td></td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </div>
  `,
  styles: `
    .matrix th.vert { height: 130px; vertical-align: bottom; padding: 6px 4px; }
    .matrix th.vert span { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; }
    .matrix td.cell { text-align: center; font-weight: 700; min-width: 34px; padding: 6px 2px; }
    .matrix td.have { background: var(--ok-bg); color: var(--ok); }
    .matrix td.miss { background: var(--bad-bg); color: var(--bad); }
    .matrix td.click { cursor: pointer; user-select: none; }
    .matrix .sticky-col { position: sticky; right: 0; background: var(--card); z-index: 1; white-space: nowrap; }
    .matrix th.sticky-col { background: var(--card-2); z-index: 2; }
  `,
})
export class EquipmentPage implements OnInit {
  private db = useDb();
  auth = inject(AuthService);
  fmtD = formatDate;

  tab = signal<Tab>('soldier');
  soldiers = signal<Soldier[]>([]);
  items = signal<EquipmentItem[]>([]);
  signings = signal<Signing[]>([]);
  selectedId = signal<string | null>(null);
  newItem = { name: '', category: 'כללי', required_qty: 1, is_basic: true };

  activeSoldiers = computed(() => this.soldiers().filter((s) => s.active));
  basicItems = computed(() => this.items().filter((i) => i.is_basic));
  selected = computed(() => this.soldiers().find((s) => s.id === this.selectedId()) ?? null);

  /** key `${soldier}|${item}` -> signing */
  private index = computed(() => {
    const m = new Map<string, Signing>();
    for (const s of this.signings()) m.set(`${s.soldier_id}|${s.item_id}`, s);
    return m;
  });

  private missingMap = computed(() => {
    const idx = this.index();
    const res = new Map<string, { item: EquipmentItem; missing: number }[]>();
    for (const s of this.activeSoldiers()) {
      const list: { item: EquipmentItem; missing: number }[] = [];
      for (const it of this.basicItems()) {
        const q = idx.get(`${s.id}|${it.id}`)?.quantity ?? 0;
        if (q < it.required_qty) list.push({ item: it, missing: it.required_qty - q });
      }
      res.set(s.id, list);
    }
    return res;
  });

  soldiersWithMissing = computed(() =>
    this.activeSoldiers().filter((s) => (this.missingMap().get(s.id)?.length ?? 0) > 0),
  );
  totalMissing = computed(() =>
    [...this.missingMap().values()].reduce((n, l) => n + l.length, 0),
  );
  missingByItem = computed(() => {
    const out: { item: EquipmentItem; soldiers: Soldier[]; names: string }[] = [];
    for (const it of this.basicItems()) {
      const ss = this.activeSoldiers().filter((s) =>
        this.missingMap().get(s.id)?.some((m) => m.item.id === it.id),
      );
      if (ss.length) out.push({ item: it, soldiers: ss, names: ss.map((s) => s.full_name).join(', ') });
    }
    return out;
  });

  async ngOnInit() {
    const [s, i, g] = await Promise.all([
      this.db.run(this.db.sb.from('soldiers').select('*').order('full_name')),
      this.db.run(this.db.sb.from('equipment_items').select('*').order('sort').order('name')),
      this.db.run(this.db.sb.from('signings').select('*')),
    ]);
    if (s) this.soldiers.set(s as Soldier[]);
    if (i) this.items.set(i as EquipmentItem[]);
    if (g) this.signings.set(g as Signing[]);
  }

  signing(soldierId: string, itemId: string) {
    return this.index().get(`${soldierId}|${itemId}`);
  }

  missingFor(soldierId: string) {
    return this.missingMap().get(soldierId) ?? [];
  }

  openSoldier(id: string) {
    this.selectedId.set(id);
    this.tab.set('soldier');
  }

  async setQty(soldierId: string, item: EquipmentItem, qty: number) {
    if (!this.auth.canEdit()) return;
    qty = Number.isFinite(qty) ? Math.max(0, Math.floor(qty)) : 0;
    const existing = this.signing(soldierId, item.id);
    if (qty === 0) {
      if (!existing) return;
      const ok = await this.db.run(this.db.sb.from('signings').delete().eq('id', existing.id).select());
      if (ok) this.signings.update((l) => l.filter((x) => x.id !== existing.id));
      return;
    }
    if (existing) {
      await this.patch(existing, { quantity: qty });
      return;
    }
    const d = await this.db.run(
      this.db.sb
        .from('signings')
        .insert({ soldier_id: soldierId, item_id: item.id, quantity: qty })
        .select()
        .single(),
    );
    if (d) this.signings.update((l) => [...l, d as Signing]);
  }

  toggleCell(soldierId: string, item: EquipmentItem) {
    if (!this.auth.canEdit()) return;
    const q = this.signing(soldierId, item.id)?.quantity ?? 0;
    void this.setQty(soldierId, item, q >= item.required_qty ? 0 : item.required_qty);
  }

  async patch(sg: Signing, changes: Partial<Signing>) {
    const ok = await this.db.run(
      this.db.sb.from('signings').update(changes).eq('id', sg.id).select(),
    );
    if (ok) this.signings.update((l) => l.map((x) => (x.id === sg.id ? { ...x, ...changes } : x)));
  }

  async addItem() {
    const name = this.newItem.name.trim();
    if (!name) return;
    const sort = Math.max(0, ...this.items().map((i) => i.sort)) + 1;
    const d = await this.db.run(
      this.db.sb
        .from('equipment_items')
        .insert({ ...this.newItem, name, sort })
        .select()
        .single(),
      'נוסף',
    );
    if (d) {
      this.items.update((l) => [...l, d as EquipmentItem]);
      this.newItem = { name: '', category: this.newItem.category, required_qty: 1, is_basic: true };
    }
  }

  async patchItem(it: EquipmentItem, changes: Partial<EquipmentItem>) {
    const ok = await this.db.run(
      this.db.sb.from('equipment_items').update(changes).eq('id', it.id).select(),
    );
    if (ok)
      this.items.update((l) =>
        l
          .map((x) => (x.id === it.id ? { ...x, ...changes } : x))
          .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'he')),
      );
  }

  async deleteItem(it: EquipmentItem) {
    if (!confirm(`למחוק את "${it.name}"? כל ההחתמות על הפריט יימחקו.`)) return;
    const ok = await this.db.run(this.db.sb.from('equipment_items').delete().eq('id', it.id).select());
    if (ok) {
      this.items.update((l) => l.filter((x) => x.id !== it.id));
      this.signings.update((l) => l.filter((x) => x.item_id !== it.id));
    }
  }

  // ---------- Reports ----------
  private soldierText(s: Soldier) {
    const lines = [`*החתמות – ${s.full_name}* (${s.personal_number})`, ''];
    for (const it of this.items()) {
      const q = this.signing(s.id, it.id)?.quantity ?? 0;
      if (!q && !it.is_basic) continue;
      const mark = it.is_basic && q < it.required_qty ? '❌' : '✅';
      const sg = this.signing(s.id, it.id);
      lines.push(`${mark} ${it.name}: ${q}${it.is_basic ? '/' + it.required_qty : ''}${sg?.serial ? ' (' + sg.serial + ')' : ''}`);
    }
    return lines.join('\n');
  }

  private missingText() {
    const lines = [`*דוח חוסרים בציוד – ${formatDate(new Date().toISOString())}*`, ''];
    if (!this.soldiersWithMissing().length) lines.push('אין חוסרים ✅');
    for (const s of this.soldiersWithMissing()) {
      const m = this.missingFor(s.id)
        .map((x) => x.item.name + (x.missing > 1 ? ` ×${x.missing}` : ''))
        .join(', ');
      lines.push(`• ${s.full_name} (${s.personal_number}): ${m}`);
    }
    return lines.join('\n');
  }

  async copySoldier(s: Soldier) {
    if (await copyText(this.soldierText(s))) this.db.toast.ok('הועתק');
  }
  shareSoldier(s: Soldier) {
    openWhatsapp(this.soldierText(s));
  }
  async copyMissing() {
    if (await copyText(this.missingText())) this.db.toast.ok('הועתק');
  }
  shareMissing() {
    openWhatsapp(this.missingText());
  }
}
