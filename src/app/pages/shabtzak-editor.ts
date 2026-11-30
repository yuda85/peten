import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { useDb } from '../core/db';
import { AuthService } from '../core/auth.service';
import { Shabtzak, ShabtzakData, Soldier, VehicleTemplate } from '../core/models';
import { copyText, openWhatsapp } from '../core/share';
import { shabtzakText } from '../core/shabtzak-text';
import { dataFromTemplates } from './shabtzak-list';

type Target = { kind: 'pool' } | { kind: 'slot'; v: number; s: number };

@Component({
  selector: 'app-shabtzak-editor',
  imports: [FormsModule, RouterLink, CdkDropListGroup, CdkDropList, CdkDrag],
  template: `
    <div class="page">
      @if (loaded()) {
        <div class="page-head">
          <div class="row">
            <a routerLink="/shabtzak" class="btn sm ghost">→ חזרה</a>
            <h1>שבצ"ק</h1>
            <span class="small muted">{{ saveState() }}</span>
          </div>
          <div class="row">
            <button class="btn" (click)="copy()">העתק</button>
            <button class="btn wa" (click)="share()">שלח בוואטסאפ</button>
          </div>
        </div>

        <div class="card row meta">
          <label class="field" style="flex:2 1 200px"><span>כותרת</span>
            <input [ngModel]="title()" (ngModelChange)="title.set($event); touch()" [readonly]="!canEdit()" placeholder='למשל: סיור בוקר' />
          </label>
          <label class="field" style="flex:1 1 140px"><span>תאריך</span>
            <input type="date" [ngModel]="date()" (ngModelChange)="date.set($event); touch()" [readonly]="!canEdit()" />
          </label>
          <label class="field" style="flex:3 1 240px"><span>הערות</span>
            <input [ngModel]="notes()" (ngModelChange)="notes.set($event); touch()" [readonly]="!canEdit()" />
          </label>
        </div>

        @if (canEdit()) {
          <p class="muted small hint">
            גרור חייל לתפקיד ברכב, או לחץ על חייל ואז על תפקיד. גרירה לתפקיד תפוס מחליפה ביניהם. גרירה חזרה לרשימה מורידה מהרכב.
          </p>
        }

        <div class="board" cdkDropListGroup>
          <!-- ======== Pool of unassigned soldiers ======== -->
          <aside class="card pool-card">
            <div class="row spread">
              <h3 style="margin:0">פנויים ({{ pool().length }})</h3>
            </div>
            <input class="pool-search" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="חיפוש..." />
            <div
              class="pool"
              cdkDropList
              cdkDropListSortingDisabled
              [cdkDropListData]="poolTarget"
              [cdkDropListDisabled]="!canEdit()"
              (cdkDropListDropped)="drop($event)"
            >
              @for (s of filteredPool(); track s.id) {
                <div
                  class="chip"
                  cdkDrag
                  [cdkDragData]="s.id"
                  [cdkDragDisabled]="!canEdit()"
                  [cdkDragStartDelay]="{ touch: 150, mouse: 0 }"
                  [class.sel]="picked()?.id === s.id"
                  (click)="pick(s.id, poolTarget)"
                >
                  <span class="name">{{ s.full_name }}</span>
                  <span class="pos">{{ s.position }}</span>
                </div>
              } @empty {
                <div class="muted small empty-pool">{{ pool().length ? 'אין תוצאות' : 'כולם משובצים' }}</div>
              }
            </div>
          </aside>

          <!-- ======== Vehicles ======== -->
          <section class="vehicles">
            @for (v of data().vehicles; track v.id; let vi = $index) {
              <div class="card vehicle">
                <div class="v-head">
                  @if (canEdit()) {
                    <input class="v-name" [ngModel]="v.name" (ngModelChange)="mutate(d => d.vehicles[vi].name = $event)" />
                    <input class="v-plate" [ngModel]="v.plate" (ngModelChange)="mutate(d => d.vehicles[vi].plate = $event)" placeholder="מס' רכב" dir="ltr" />
                    <button class="btn sm ghost danger icon-btn" title="הסר רכב" (click)="removeVehicle(vi)">✕</button>
                  } @else {
                    <b>🚙 {{ v.name }}</b> <span class="muted small num">{{ v.plate }}</span>
                  }
                </div>

                @for (slot of v.slots; track $index; let si = $index) {
                  <div class="slot-row">
                    @if (canEdit()) {
                      <input class="role" [ngModel]="slot.role" (ngModelChange)="mutate(d => d.vehicles[vi].slots[si].role = $event)" placeholder="תפקיד" />
                    } @else {
                      <span class="role ro">{{ slot.role }}</span>
                    }
                    <div
                      class="slot"
                      cdkDropList
                      cdkDropListSortingDisabled
                      [cdkDropListData]="{ kind: 'slot', v: vi, s: si }"
                      [cdkDropListDisabled]="!canEdit()"
                      (cdkDropListDropped)="drop($any($event))"
                      [class.filled]="!!slot.soldierId"
                      [class.target]="!!picked() && canEdit()"
                      (click)="slotClick(vi, si)"
                    >
                      @if (slot.soldierId && soldierMap().get(slot.soldierId); as s) {
                        <div
                          class="chip in-slot"
                          cdkDrag
                          [cdkDragData]="s.id"
                          [cdkDragDisabled]="!canEdit()"
                          [cdkDragStartDelay]="{ touch: 150, mouse: 0 }"
                          [class.sel]="picked()?.id === s.id"
                        >
                          <span class="name">{{ s.full_name }}</span>
                          <span class="pn num">{{ s.personal_number }}</span>
                        </div>
                      } @else {
                        <span class="placeholder">{{ canEdit() ? 'גרור לכאן' : '—' }}</span>
                      }
                    </div>
                    @if (canEdit()) {
                      @if (slot.soldierId) {
                        <button class="btn sm ghost icon-btn" title="הורד מהרכב" (click)="unassign(vi, si)">↩</button>
                      } @else {
                        <button class="btn sm ghost danger icon-btn" title="מחק תפקיד" (click)="removeSlot(vi, si)">✕</button>
                      }
                    }
                  </div>
                }

                @if (canEdit()) {
                  <button class="btn sm ghost add-slot" (click)="addSlot(vi)">+ תפקיד</button>
                }
              </div>
            }

            @if (canEdit()) {
              <div class="card add-vehicle stack">
                <button class="btn" (click)="addVehicle()">+ הוסף רכב</button>
                <button class="btn ghost sm" (click)="resetFromTemplates()">טען מחדש מהרכבים הקבועים</button>
                <button class="btn ghost sm danger" (click)="clearAll()">נקה את כל השיבוצים</button>
              </div>
            }
          </section>
        </div>
      } @else {
        <div class="empty">טוען...</div>
      }
    </div>
  `,
  styles: `
    .meta { margin-bottom: 10px; align-items: flex-end; }
    .hint { margin: 0 0 10px; }
    .board { display: grid; grid-template-columns: 260px 1fr; gap: 12px; align-items: start; }
    .pool-card { position: sticky; top: 70px; display: flex; flex-direction: column; gap: 8px; max-height: calc(100vh - 90px); }
    .pool { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; min-height: 60px; padding: 2px; }
    .empty-pool { text-align: center; padding: 16px 0; }
    .vehicles { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
    .vehicle { display: flex; flex-direction: column; gap: 6px; }
    .v-head { display: flex; gap: 6px; align-items: center; margin-bottom: 4px; }
    .v-name { font-weight: 700; flex: 1 1 auto; }
    .v-plate { flex: 0 0 96px; }
    .slot-row { display: flex; gap: 6px; align-items: center; }
    .role { flex: 0 0 84px; min-height: 40px; padding: 4px 8px; font-size: 0.85rem; }
    .role.ro { color: var(--muted); font-weight: 600; display: flex; align-items: center; }
    .slot {
      flex: 1 1 auto; min-height: 44px; border: 1.5px dashed var(--border); border-radius: 10px;
      display: flex; align-items: center; padding: 3px; transition: border-color .15s, background .15s;
    }
    .slot.filled { border-style: solid; border-color: transparent; padding: 0; }
    .slot.target:not(.filled) { border-color: var(--accent); }
    .slot.cdk-drop-list-receiving, .pool.cdk-drop-list-receiving { background: color-mix(in srgb, var(--accent) 6%, transparent); }
    .slot.cdk-drop-list-dragging { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); }
    .placeholder { color: var(--muted); font-size: 0.8rem; padding-inline-start: 8px; }
    .chip {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      background: var(--card-2); border: 1px solid var(--border); border-radius: 10px;
      padding: 8px 10px; cursor: grab; user-select: none; touch-action: manipulation; width: 100%;
    }
    .chip:active { cursor: grabbing; }
    .chip.in-slot { background: color-mix(in srgb, var(--accent) 14%, var(--card-2)); border-color: color-mix(in srgb, var(--accent) 40%, var(--border)); min-height: 44px; }
    .chip.sel { outline: 2px solid var(--accent); }
    .chip .name { font-weight: 600; }
    .chip .pos, .chip .pn { color: var(--muted); font-size: 0.78rem; }
    .add-slot { align-self: flex-start; }
    .add-vehicle { justify-content: center; align-items: stretch; border-style: dashed; }
    @media (max-width: 760px) {
      .board { grid-template-columns: 1fr; }
      .pool-card { position: static; max-height: none; }
      .pool { flex-direction: row; flex-wrap: wrap; max-height: 210px; }
      .pool .chip { width: auto; }
      .vehicles { grid-template-columns: 1fr; }
    }
  `,
})
export class ShabtzakEditorPage implements OnInit, OnDestroy {
  readonly id = input.required<string>();

  private db = useDb();
  private auth = inject(AuthService);
  canEdit = this.auth.canEdit;

  readonly poolTarget: Target = { kind: 'pool' };

  loaded = signal(false);
  title = signal('');
  date = signal('');
  notes = signal('');
  data = signal<ShabtzakData>({ vehicles: [] });
  soldiers = signal<Soldier[]>([]);
  templates = signal<VehicleTemplate[]>([]);
  q = signal('');
  picked = signal<{ id: string; from: Target } | null>(null);
  saveState = signal('');

  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  soldierMap = computed(() => new Map(this.soldiers().map((s) => [s.id, s])));
  assignedIds = computed(() => {
    const set = new Set<string>();
    for (const v of this.data().vehicles) for (const s of v.slots) if (s.soldierId) set.add(s.soldierId);
    return set;
  });
  pool = computed(() => this.soldiers().filter((s) => s.active && !this.assignedIds().has(s.id)));
  filteredPool = computed(() => {
    const q = this.q().trim();
    return q ? this.pool().filter((s) => s.full_name.includes(q) || s.position.includes(q) || s.personal_number.includes(q)) : this.pool();
  });

  async ngOnInit() {
    const [sh, so, vt] = await Promise.all([
      this.db.run(this.db.sb.from('shabtzaks').select('*').eq('id', this.id()).single()),
      this.db.run(this.db.sb.from('soldiers').select('*').order('full_name')),
      this.db.run(this.db.sb.from('vehicles').select('*').order('sort').order('name')),
    ]);
    if (so) this.soldiers.set(so as Soldier[]);
    if (vt) this.templates.set(vt as VehicleTemplate[]);
    if (sh) {
      const s = sh as Shabtzak;
      this.title.set(s.title);
      this.date.set(s.date);
      this.notes.set(s.notes);
      this.data.set(s.data?.vehicles ? s.data : { vehicles: [] });
    }
    this.loaded.set(true);
  }

  ngOnDestroy() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      void this.save();
    }
  }

  // ---------- mutations ----------
  mutate(fn: (d: ShabtzakData) => void) {
    if (!this.canEdit()) return;
    const copy: ShabtzakData = structuredClone(this.data());
    fn(copy);
    this.data.set(copy);
    this.touch();
  }

  touch() {
    if (!this.canEdit()) return;
    this.saveState.set('לא נשמר...');
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), 700);
  }

  async save() {
    this.saveTimer = null;
    this.saveState.set('שומר...');
    const ok = await this.db.run(
      this.db.sb
        .from('shabtzaks')
        .update({
          title: this.title(),
          date: this.date(),
          notes: this.notes(),
          data: this.data(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', this.id())
        .select(),
    );
    this.saveState.set(ok ? 'נשמר ✓' : 'שגיאה בשמירה');
  }

  /** Move soldier `id` from `from` to `to`. Dropping on an occupied slot swaps. */
  private move(id: string, from: Target, to: Target) {
    if (from.kind === 'slot' && to.kind === 'slot' && from.v === to.v && from.s === to.s) return;
    this.mutate((d) => {
      if (to.kind === 'pool') {
        if (from.kind === 'slot') d.vehicles[from.v].slots[from.s].soldierId = null;
        return;
      }
      const target = d.vehicles[to.v].slots[to.s];
      const occupant = target.soldierId;
      target.soldierId = id;
      if (from.kind === 'slot') d.vehicles[from.v].slots[from.s].soldierId = occupant;
      // from pool: previous occupant simply returns to the pool
    });
  }

  drop(e: CdkDragDrop<Target>) {
    this.picked.set(null);
    if (e.previousContainer === e.container) return;
    this.move(e.item.data as string, e.previousContainer.data, e.container.data);
  }

  // ---------- tap-to-assign (mobile friendly) ----------
  pick(id: string, from: Target) {
    if (!this.canEdit()) return;
    this.picked.set(this.picked()?.id === id ? null : { id, from });
  }

  slotClick(v: number, s: number) {
    if (!this.canEdit()) return;
    const p = this.picked();
    const here: Target = { kind: 'slot', v, s };
    const occupant = this.data().vehicles[v].slots[s].soldierId;
    if (p) {
      this.move(p.id, p.from, here);
      this.picked.set(null);
    } else if (occupant) {
      this.picked.set({ id: occupant, from: here });
    }
  }

  unassign(v: number, s: number) {
    this.mutate((d) => (d.vehicles[v].slots[s].soldierId = null));
  }

  addSlot(v: number) {
    this.mutate((d) => d.vehicles[v].slots.push({ role: 'לוחם', soldierId: null }));
  }

  removeSlot(v: number, s: number) {
    this.mutate((d) => d.vehicles[v].slots.splice(s, 1));
  }

  addVehicle() {
    this.mutate((d) =>
      d.vehicles.push({
        id: crypto.randomUUID(),
        name: `רכב ${d.vehicles.length + 1}`,
        plate: '',
        slots: ['מפקד', 'נהג', 'לוחם', 'לוחם'].map((role) => ({ role, soldierId: null })),
      }),
    );
  }

  removeVehicle(v: number) {
    const veh = this.data().vehicles[v];
    if (veh.slots.some((s) => s.soldierId) && !confirm(`להסיר את ${veh.name}? המשובצים יחזרו לרשימה.`)) return;
    this.mutate((d) => d.vehicles.splice(v, 1));
  }

  resetFromTemplates() {
    if (!confirm('לטעון מחדש את הרכבים הקבועים? כל השיבוצים הנוכחיים יימחקו.')) return;
    this.mutate((d) => (d.vehicles = dataFromTemplates(this.templates()).vehicles));
  }

  clearAll() {
    if (!confirm('לנקות את כל השיבוצים?')) return;
    this.mutate((d) => d.vehicles.forEach((v) => v.slots.forEach((s) => (s.soldierId = null))));
  }

  // ---------- share ----------
  private text() {
    return shabtzakText(this.title(), this.date(), this.notes(), this.data(), this.soldierMap());
  }

  async copy() {
    if (await copyText(this.text())) this.db.toast.ok('השבצ"ק הועתק');
  }

  share() {
    openWhatsapp(this.text());
  }
}
