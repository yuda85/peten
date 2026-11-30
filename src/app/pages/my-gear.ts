import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { useDb } from '../core/db';
import { AuthService } from '../core/auth.service';
import { EquipmentItem, Signing, Soldier } from '../core/models';
import { ItemPicker, PickResult } from '../shared/item-picker';

/** Self-service: a soldier records the equipment they are signed on. */
@Component({
  selector: 'app-my-gear',
  imports: [ItemPicker],
  template: `
    <div class="page">
      <div class="page-head"><h1>הציוד שלי</h1></div>

      @if (loading()) {
        <div class="empty card">טוען…</div>
      } @else if (!soldier()) {
        <div class="empty card">
          המספר האישי שלך ({{ auth.profile()?.personal_number || 'לא הוזן' }}) לא נמצא ברשימת החיילים.
          פנה למפקד שיעדכן אותו.
        </div>
      } @else {
        @let s = soldier()!;
        <p class="muted">
          {{ s.full_name }} · <span class="num">{{ s.personal_number }}</span><br />
          הכנס כאן רק את מה שאתה חתום עליו בפועל. מה שלא חתום – מחק.
        </p>

        <div class="card row" style="margin-bottom:12px">
          <b class="small">+ הוסף ציוד</b>
          <app-item-picker [items]="options()" placeholder="הקלד שם פריט מהרשימה…" (picked)="add($event)" />
        </div>

        <div class="table-wrap">
          <table>
            <thead><tr><th>פריט</th><th>כמות</th><th>מס' צ' / סריאלי</th><th>הערות</th><th></th></tr></thead>
            <tbody>
              @for (row of mine(); track row.sg.id) {
                <tr>
                  <td>
                    {{ row.item.name }}
                    @if (row.item.is_basic && row.sg.quantity < row.item.required_qty) {
                      <span class="badge bad">נדרש {{ row.item.required_qty }}</span>
                    }
                  </td>
                  <td><input type="number" min="1" style="width:70px" [value]="row.sg.quantity"
                    (change)="setQty(row.sg, $any($event.target).valueAsNumber)" /></td>
                  <td><input dir="ltr" style="width:130px" [value]="row.sg.serial"
                    (change)="patch(row.sg, { serial: $any($event.target).value.trim() })" /></td>
                  <td><input [value]="row.sg.notes"
                    (change)="patch(row.sg, { notes: $any($event.target).value.trim() })" /></td>
                  <td><button class="btn sm ghost danger" (click)="remove(row.sg, row.item)">מחק</button></td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="empty">עוד לא הוספת ציוד – חפש למעלה</td></tr>
              }
            </tbody>
          </table>
        </div>

        @if (missingBasic().length) {
          <h3 style="margin-top:16px">ציוד בסיס שלא רשום אצלך</h3>
          <div class="row">
            @for (it of missingBasic(); track it.id) {
              <button class="badge bad" style="cursor:pointer;border:0" title="הוסף" (click)="add({ item: it, name: it.name })">
                + {{ it.name }}
              </button>
            }
          </div>
        }
      }
    </div>
  `,
})
export class MyGearPage implements OnInit {
  private db = useDb();
  auth = inject(AuthService);

  loading = signal(true);
  soldier = signal<Soldier | null>(null);
  items = signal<EquipmentItem[]>([]);
  signings = signal<Signing[]>([]);

  private itemById = computed(() => new Map(this.items().map((i) => [i.id, i])));
  mine = computed(() =>
    this.signings()
      .map((sg) => ({ sg, item: this.itemById().get(sg.item_id)! }))
      .filter((r) => r.item)
      .sort((a, b) => a.item.sort - b.item.sort),
  );
  private signedIds = computed(() => new Set(this.signings().map((s) => s.item_id)));
  options = computed(() => this.items().filter((i) => !this.signedIds().has(i.id)));
  missingBasic = computed(() => this.options().filter((i) => i.is_basic));

  async ngOnInit() {
    const { data: id } = await this.db.sb.rpc('my_soldier_id');
    if (id) {
      const [so, it, sg] = await Promise.all([
        this.db.run(this.db.sb.from('soldiers').select('*').eq('id', id).single()),
        this.db.run(this.db.sb.from('equipment_items').select('*').order('sort').order('name')),
        this.db.run(this.db.sb.from('signings').select('*').eq('soldier_id', id)),
      ]);
      this.soldier.set(so ? (so as unknown as Soldier) : null);
      if (it) this.items.set(it as EquipmentItem[]);
      if (sg) this.signings.set(sg as Signing[]);
    }
    this.loading.set(false);
  }

  async add(p: PickResult) {
    const s = this.soldier();
    if (!s || !p.item) return;
    const quantity = p.item.is_basic ? p.item.required_qty : 1;
    const d = await this.db.run(
      this.db.sb.from('signings').insert({ soldier_id: s.id, item_id: p.item.id, quantity }).select().single(),
      `${p.item.name} נוסף`,
    );
    if (d) this.signings.update((l) => [...l, d as Signing]);
  }

  async setQty(sg: Signing, n: number) {
    const quantity = Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1;
    await this.patch(sg, { quantity });
  }

  async patch(sg: Signing, changes: Partial<Signing>) {
    const ok = await this.db.run(this.db.sb.from('signings').update(changes).eq('id', sg.id).select());
    if (ok) this.signings.update((l) => l.map((x) => (x.id === sg.id ? { ...x, ...changes } : x)));
  }

  async remove(sg: Signing, item: EquipmentItem) {
    if (!confirm(`למחוק את "${item.name}" מהציוד שלך?`)) return;
    const ok = await this.db.run(this.db.sb.from('signings').delete().eq('id', sg.id).select(), 'נמחק');
    if (ok) this.signings.update((l) => l.filter((x) => x.id !== sg.id));
  }
}
