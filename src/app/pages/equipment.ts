import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { useDb } from '../core/db';
import { AuthService } from '../core/auth.service';
import { EquipmentItem, PlatoonGear, Signing, Soldier } from '../core/models';
import { copyText, formatDate, openWhatsapp } from '../core/share';

type Tab = 'soldier' | 'matrix' | 'missing' | 'gear' | 'catalog';

const emptyGear = () => ({ name: '', category: 'כללי', quantity: 1, serial: '', signer_id: null as string | null, notes: '' });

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
        <button [class.active]="tab() === 'gear'" (click)="tab.set('gear')">ציוד מחלקתי</button>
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
                  @for (it of soldierItems(s.id); track it.id) {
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
                        @if (!it.is_basic && auth.canEdit()) {
                          <button class="btn sm ghost danger" title="הסר מהחייל" (click)="setQty(s.id, it, 0)">✕</button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            @if (auth.canEdit()) {
              <div class="card row" style="margin-top:12px">
                <b class="small">+ ציוד נוסף</b>
                <input class="grow" style="flex:2 1 160px" list="extra-items" [(ngModel)]="extra.name"
                  placeholder="שם פריט (קיים או חדש)" />
                <datalist id="extra-items">
                  @for (it of extraOptions(s.id); track it.id) { <option [value]="it.name"></option> }
                </datalist>
                <input type="number" min="1" style="width:70px" [(ngModel)]="extra.quantity" title="כמות" />
                <input style="flex:1 1 110px" dir="ltr" [(ngModel)]="extra.serial" placeholder="מס' צ' / סריאלי" />
                <input style="flex:1 1 120px" [(ngModel)]="extra.notes" placeholder="הערות" />
                <button class="btn primary" (click)="addExtra(s.id)">הוסף לחייל</button>
              </div>
            }

            @if (gearOf(s.id).length) {
              <h3 style="margin-top:16px">ציוד מחלקתי שחתום עליו</h3>
              <div class="row">
                @for (g of gearOf(s.id); track g.id) {
                  <span class="badge">{{ g.name }}{{ g.quantity > 1 ? ' ×' + g.quantity : '' }}{{ g.serial ? ' (' + g.serial + ')' : '' }}</span>
                }
              </div>
            }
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

        <!-- ================= Platoon gear ================= -->
        @case ('gear') {
          <p class="muted small">
            ציוד של כל המחלקה שמפקד חתום עליו בפועל. לא נכנס לחוסרים של החיילים.
          </p>
          @if (auth.canEdit()) {
            <div class="card row" style="margin-bottom:12px">
              <input class="grow" style="flex:2 1 160px" [(ngModel)]="newGear.name" placeholder="שם פריט" />
              <input style="flex:1 1 100px" [(ngModel)]="newGear.category" placeholder="קטגוריה" />
              <input type="number" min="1" style="width:70px" [(ngModel)]="newGear.quantity" title="כמות" />
              <input style="flex:1 1 110px" [(ngModel)]="newGear.serial" placeholder="מס' צ' / סריאלי" dir="ltr" />
              <select style="flex:1 1 150px" [(ngModel)]="newGear.signer_id">
                <option [ngValue]="null">חותם —</option>
                @for (s of activeSoldiers(); track s.id) { <option [ngValue]="s.id">{{ s.full_name }}</option> }
              </select>
              <button class="btn primary" (click)="addGear()">הוסף</button>
            </div>
          }

          <div class="row" style="margin-bottom:10px">
            <select style="max-width:220px" [ngModel]="gearFilter()" (ngModelChange)="gearFilter.set($event)">
              <option value="">כל החותמים</option>
              <option value="none">ללא חותם</option>
              @for (s of gearSigners(); track s.id) { <option [value]="s.id">{{ s.full_name }}</option> }
            </select>
            <span class="muted small">{{ filteredGear().length }} פריטים</span>
            <span class="grow"></span>
            <button class="btn sm" (click)="copyGear()">העתק</button>
            <button class="btn sm wa" (click)="shareGear()">וואטסאפ</button>
          </div>

          <div class="table-wrap">
            <table>
              <thead><tr><th>פריט</th><th>קטגוריה</th><th>כמות</th><th>מס' צ' / סריאלי</th><th>חותם</th><th>הערות</th><th>נחתם</th><th></th></tr></thead>
              <tbody>
                @for (g of filteredGear(); track g.id) {
                  <tr>
                    @if (auth.canEdit()) {
                      <td><input [ngModel]="g.name" (change)="patchGear(g, { name: $any($event.target).value })" /></td>
                      <td><input style="width:110px" [ngModel]="g.category" (change)="patchGear(g, { category: $any($event.target).value })" /></td>
                      <td><input type="number" min="0" style="width:64px" [ngModel]="g.quantity"
                        (change)="patchGear(g, { quantity: clampQty($any($event.target).valueAsNumber) })" /></td>
                      <td><input style="width:120px" dir="ltr" [ngModel]="g.serial" (change)="patchGear(g, { serial: $any($event.target).value })" /></td>
                      <td>
                        <select [ngModel]="g.signer_id" (ngModelChange)="patchGear(g, { signer_id: $event, signed_at: nowIso() })">
                          <option [ngValue]="null">—</option>
                          @for (s of signerOptions(g); track s.id) {
                            <option [ngValue]="s.id">{{ s.full_name }}{{ s.active ? '' : ' (לא פעיל)' }}</option>
                          }
                        </select>
                      </td>
                      <td><input [ngModel]="g.notes" (change)="patchGear(g, { notes: $any($event.target).value })" /></td>
                      <td class="muted small num">{{ fmtD(g.signed_at) }}</td>
                      <td><button class="btn sm ghost danger" (click)="deleteGear(g)">מחק</button></td>
                    } @else {
                      <td>{{ g.name }}</td>
                      <td class="muted small">{{ g.category }}</td>
                      <td class="num">{{ g.quantity }}</td>
                      <td class="num">{{ g.serial }}</td>
                      <td>@if (signerName(g)) { {{ signerName(g) }} } @else { <span class="badge warn">אין חותם</span> }</td>
                      <td>{{ g.notes }}</td>
                      <td class="muted small num">{{ fmtD(g.signed_at) }}</td>
                      <td></td>
                    }
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="empty">אין ציוד מחלקתי{{ auth.canEdit() ? ' – הוסף למעלה' : '' }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        }

        <!-- ================= Catalog ================= -->
        @case ('catalog') {
          <p class="muted small">
            "ציוד בסיס" = מה שכל חייל צריך. פריט שאינו בסיס (ציוד נוסף) מופיע רק אצל מי שחתום עליו –
            מוסיפים אותו לחייל מ"לפי חייל" ← "+ ציוד נוסף".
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
    .matrix th.vert {
      vertical-align: bottom; text-align: center; padding: 6px 4px;
      min-width: 64px; max-width: 92px; white-space: normal; line-height: 1.25;
      font-size: 12px; font-weight: 600;
    }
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

  // ---------- Extra (non-basic) gear per soldier ----------
  extra = { name: '', quantity: 1, serial: '', notes: '' };

  /** Basic kit + any extra item this soldier is signed on. */
  soldierItems = (soldierId: string) =>
    this.items().filter((it) => it.is_basic || (this.signing(soldierId, it.id)?.quantity ?? 0) > 0);

  /** Catalog extras the soldier does not have yet (autocomplete). */
  extraOptions = (soldierId: string) =>
    this.items().filter((it) => !it.is_basic && !this.signing(soldierId, it.id));

  async addExtra(soldierId: string) {
    const name = this.extra.name.trim();
    if (!name) return;
    const qty = this.clampQty(this.extra.quantity) || 1;
    let item = this.items().find((i) => i.name.trim() === name);
    if (!item) {
      const sort = Math.max(0, ...this.items().map((i) => i.sort)) + 1;
      const d = await this.db.run(
        this.db.sb
          .from('equipment_items')
          .insert({ name, category: 'נוסף', is_basic: false, required_qty: 1, sort })
          .select()
          .single(),
      );
      if (!d) return;
      item = d as EquipmentItem;
      this.items.update((l) => [...l, item!]);
    }
    const existing = this.signing(soldierId, item.id);
    const row = { quantity: qty, serial: this.extra.serial.trim(), notes: this.extra.notes.trim() };
    if (existing) {
      await this.patch(existing, row);
    } else {
      const d = await this.db.run(
        this.db.sb.from('signings').insert({ soldier_id: soldierId, item_id: item.id, ...row }).select().single(),
      );
      if (!d) return;
      this.signings.update((l) => [...l, d as Signing]);
    }
    this.db.toast.ok(`${name} נוסף`);
    this.extra = { name: '', quantity: 1, serial: '', notes: '' };
  }

  // ---------- Platoon gear ----------
  gear = signal<PlatoonGear[]>([]);
  gearFilter = signal<string>('');
  newGear = emptyGear();
  nowIso = () => new Date().toISOString();
  clampQty = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

  private soldierById = computed(() => new Map(this.soldiers().map((s) => [s.id, s])));
  signerName = (g: PlatoonGear) => (g.signer_id ? this.soldierById().get(g.signer_id)?.full_name ?? '' : '');
  /** Active soldiers, plus the current signer even if no longer active (so the select doesn't blank out). */
  signerOptions = (g: PlatoonGear) =>
    this.soldiers().filter((s) => s.active || s.id === g.signer_id);
  gearOf = (soldierId: string) => this.gear().filter((g) => g.signer_id === soldierId);
  gearSigners = computed(() => {
    const ids = new Set(this.gear().map((g) => g.signer_id).filter((x): x is string => !!x));
    return this.soldiers().filter((s) => ids.has(s.id));
  });
  filteredGear = computed(() => {
    const f = this.gearFilter();
    const list = this.gear();
    if (!f) return list;
    if (f === 'none') return list.filter((g) => !g.signer_id);
    return list.filter((g) => g.signer_id === f);
  });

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
    // Separate request: keep the page working even if migration 003 was not run yet.
    const pg = await this.db.sb.from('platoon_gear').select('*').order('sort').order('name');
    if (!pg.error) this.gear.set(pg.data as PlatoonGear[]);
  }

  async addGear() {
    const name = this.newGear.name.trim();
    if (!name) return;
    const sort = Math.max(0, ...this.gear().map((g) => g.sort)) + 1;
    const d = await this.db.run(
      this.db.sb
        .from('platoon_gear')
        .insert({ ...this.newGear, name, quantity: this.clampQty(this.newGear.quantity) || 1, sort })
        .select()
        .single(),
      'נוסף',
    );
    if (d) {
      this.gear.update((l) => [...l, d as PlatoonGear]);
      this.newGear = { ...emptyGear(), category: this.newGear.category, signer_id: this.newGear.signer_id };
    }
  }

  async patchGear(g: PlatoonGear, changes: Partial<PlatoonGear>) {
    const ok = await this.db.run(this.db.sb.from('platoon_gear').update(changes).eq('id', g.id).select());
    if (ok) this.gear.update((l) => l.map((x) => (x.id === g.id ? { ...x, ...changes } : x)));
  }

  async deleteGear(g: PlatoonGear) {
    if (!confirm(`למחוק את "${g.name}"?`)) return;
    const ok = await this.db.run(this.db.sb.from('platoon_gear').delete().eq('id', g.id).select());
    if (ok) this.gear.update((l) => l.filter((x) => x.id !== g.id));
  }

  private gearText() {
    const lines = [`*ציוד מחלקתי – ${formatDate(new Date().toISOString())}*`];
    const groups = new Map<string, PlatoonGear[]>();
    for (const g of this.filteredGear()) {
      const k = this.signerName(g) || 'ללא חותם';
      groups.set(k, [...(groups.get(k) ?? []), g]);
    }
    for (const [signer, list] of groups) {
      const s = list[0].signer_id ? this.soldierById().get(list[0].signer_id) : undefined;
      lines.push('', `👤 *${signer}*${s ? ' – ' + s.personal_number : ''}`);
      for (const g of list)
        lines.push(`• ${g.name}${g.quantity > 1 ? ' ×' + g.quantity : ''}${g.serial ? ' (' + g.serial + ')' : ''}${g.notes ? ' – ' + g.notes : ''}`);
    }
    if (!groups.size) lines.push('', 'אין פריטים');
    return lines.join('\n');
  }
  async copyGear() {
    if (await copyText(this.gearText())) this.db.toast.ok('הועתק');
  }
  shareGear() {
    openWhatsapp(this.gearText());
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
    const gear = this.gearOf(s.id);
    if (gear.length) {
      lines.push('', '*ציוד מחלקתי:*');
      for (const g of gear) lines.push(`• ${g.name}${g.quantity > 1 ? ' ×' + g.quantity : ''}${g.serial ? ' (' + g.serial + ')' : ''}`);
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
