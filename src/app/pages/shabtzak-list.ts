import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { useDb } from '../core/db';
import { AuthService } from '../core/auth.service';
import { Shabtzak, ShabtzakData, VehicleTemplate } from '../core/models';
import { formatDate, todayIso } from '../core/share';

export function dataFromTemplates(vehicles: VehicleTemplate[]): ShabtzakData {
  return {
    vehicles: vehicles.map((v) => ({
      id: crypto.randomUUID(),
      name: v.name,
      plate: v.plate,
      slots: v.slots.map((role) => ({ role, soldierId: null })),
    })),
  };
}

@Component({
  selector: 'app-shabtzak-list',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page">
      <div class="page-head">
        <h1>שבצ"קים</h1>
        @if (auth.canEdit()) {
          <button class="btn primary" (click)="create()" [disabled]="busy()">+ שבצ"ק חדש</button>
        }
      </div>

      <div class="tabs">
        <button [class.active]="tab() === 'list'" (click)="tab.set('list')">שבצ"קים שמורים</button>
        <button [class.active]="tab() === 'vehicles'" (click)="tab.set('vehicles')">רכבים קבועים</button>
      </div>

      @if (tab() === 'list') {
        <div class="grid">
          @for (s of list(); track s.id) {
            <div class="card stack" style="gap:8px">
              <a [routerLink]="['/shabtzak', s.id]" class="title">
                <b>{{ s.title || 'שבצ"ק' }}</b>
                <span class="muted small">{{ fmt(s.date) }}</span>
              </a>
              <div class="muted small">
                {{ s.data.vehicles.length }} רכבים · {{ assignedCount(s) }} משובצים
              </div>
              @if (auth.canEdit()) {
                <div class="row">
                  <a class="btn sm" [routerLink]="['/shabtzak', s.id]">פתח</a>
                  <button class="btn sm" (click)="duplicate(s)">שכפל</button>
                  <button class="btn sm ghost danger" (click)="remove(s)">מחק</button>
                </div>
              }
            </div>
          } @empty {
            <div class="empty card">אין שבצ"קים עדיין</div>
          }
        </div>
      } @else {
        <p class="muted small">
          הרכבים והתפקידים כאן נטענים אוטומטית לכל שבצ"ק חדש. בתוך שבצ"ק אפשר להוסיף/להוריד רכבים חד-פעמית.
        </p>
        <div class="stack">
          @for (v of vehicles(); track v.id) {
            <div class="card row">
              @if (auth.canEdit()) {
                <input style="flex:1 1 140px" [ngModel]="v.name" (change)="patchVehicle(v, { name: $any($event.target).value })" placeholder="שם רכב" />
                <input style="flex:0 1 120px" [ngModel]="v.plate" (change)="patchVehicle(v, { plate: $any($event.target).value })" placeholder="מס' רכב" dir="ltr" />
                <input style="flex:3 1 260px" [ngModel]="v.slots.join(', ')"
                  (change)="patchVehicle(v, { slots: splitSlots($any($event.target).value) })"
                  title="תפקידים מופרדים בפסיק" placeholder="מפקד, נהג, קשר, לוחם" />
                <input type="number" style="width:70px" [ngModel]="v.sort" title="סדר"
                  (change)="patchVehicle(v, { sort: $any($event.target).valueAsNumber || 0 })" />
                <button class="btn sm ghost danger" (click)="deleteVehicle(v)">מחק</button>
              } @else {
                <b>{{ v.name }}</b> <span class="muted">{{ v.plate }}</span>
                <span class="small muted">{{ v.slots.join(' · ') }}</span>
              }
            </div>
          }
          @if (auth.canEdit()) {
            <button class="btn" style="align-self:flex-start" (click)="addVehicle()">+ רכב</button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .title { display: flex; justify-content: space-between; gap: 8px; color: var(--text); text-decoration: none; font-size: 1.05rem; }
  `,
})
export class ShabtzakListPage implements OnInit {
  private db = useDb();
  private router = inject(Router);
  auth = inject(AuthService);
  fmt = formatDate;

  tab = signal<'list' | 'vehicles'>('list');
  list = signal<Shabtzak[]>([]);
  vehicles = signal<VehicleTemplate[]>([]);
  busy = signal(false);

  async ngOnInit() {
    const [l, v] = await Promise.all([
      this.db.run(
        this.db.sb.from('shabtzaks').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }),
      ),
      this.loadVehicles(),
    ]);
    if (l) this.list.set(l as Shabtzak[]);
    return v;
  }

  async loadVehicles() {
    const v = await this.db.run(this.db.sb.from('vehicles').select('*').order('sort').order('name'));
    if (v) this.vehicles.set(v as VehicleTemplate[]);
  }

  assignedCount(s: Shabtzak) {
    return s.data.vehicles.reduce((n, v) => n + v.slots.filter((x) => x.soldierId).length, 0);
  }

  async create() {
    this.busy.set(true);
    const d = await this.db.run(
      this.db.sb
        .from('shabtzaks')
        .insert({ title: '', date: todayIso(), data: dataFromTemplates(this.vehicles()), created_by: this.auth.profile()?.id })
        .select()
        .single(),
    );
    this.busy.set(false);
    if (d) await this.router.navigate(['/shabtzak', (d as Shabtzak).id]);
  }

  async duplicate(s: Shabtzak) {
    const d = await this.db.run(
      this.db.sb
        .from('shabtzaks')
        .insert({
          title: s.title,
          date: todayIso(),
          notes: s.notes,
          data: s.data,
          created_by: this.auth.profile()?.id,
        })
        .select()
        .single(),
      'שוכפל',
    );
    if (d) await this.router.navigate(['/shabtzak', (d as Shabtzak).id]);
  }

  async remove(s: Shabtzak) {
    if (!confirm(`למחוק את השבצ"ק "${s.title || formatDate(s.date)}"?`)) return;
    const ok = await this.db.run(this.db.sb.from('shabtzaks').delete().eq('id', s.id).select(), 'נמחק');
    if (ok) this.list.update((l) => l.filter((x) => x.id !== s.id));
  }

  splitSlots(v: string) {
    return v.split(/[,،]/).map((s) => s.trim()).filter(Boolean);
  }

  async addVehicle() {
    const sort = Math.max(0, ...this.vehicles().map((v) => v.sort)) + 1;
    const d = await this.db.run(
      this.db.sb.from('vehicles').insert({ name: `רכב ${this.vehicles().length + 1}`, sort }).select().single(),
    );
    if (d) this.vehicles.update((l) => [...l, d as VehicleTemplate]);
  }

  async patchVehicle(v: VehicleTemplate, changes: Partial<VehicleTemplate>) {
    const ok = await this.db.run(this.db.sb.from('vehicles').update(changes).eq('id', v.id).select());
    if (ok) this.vehicles.update((l) => l.map((x) => (x.id === v.id ? { ...x, ...changes } : x)));
  }

  async deleteVehicle(v: VehicleTemplate) {
    if (!confirm(`למחוק את ${v.name} מהרכבים הקבועים?`)) return;
    const ok = await this.db.run(this.db.sb.from('vehicles').delete().eq('id', v.id).select());
    if (ok) this.vehicles.update((l) => l.filter((x) => x.id !== v.id));
  }
}
