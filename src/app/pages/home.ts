import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { useDb } from '../core/db';
import { AuthService } from '../core/auth.service';
import { EquipmentItem, PlatoonItem, Shabtzak, Signing, Soldier } from '../core/models';
import { formatDate } from '../core/share';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  template: `
    <div class="page">
      <h1>שלום {{ auth.profile()?.full_name }}</h1>

      <div class="grid">
        <a class="card tile" routerLink="/my-gear">
          <span class="muted">הציוד שלי</span>
          <b class="sm">עדכן על מה אני חתום ←</b>
        </a>
        <a class="card tile" routerLink="/soldiers">
          <span class="muted">חיילים פעילים</span>
          <b>{{ soldiers() }}</b>
        </a>
        <a class="card tile" routerLink="/equipment">
          <span class="muted">חיילים עם חוסר בציוד בסיס</span>
          <b [style.color]="withMissing() ? 'var(--bad)' : 'var(--ok)'">{{ withMissing() }}</b>
        </a>
        <a class="card tile" routerLink="/platoon">
          <span class="muted">צהוב בעיניים – חסר / תקול</span>
          <b [style.color]="platoonBad() ? 'var(--bad)' : 'var(--ok)'">{{ platoonBad() }}</b>
          <span class="small muted">מתוך {{ platoonTotal() }} פריטים</span>
        </a>
        <a class="card tile" [routerLink]="lastShabtzak() ? ['/shabtzak', lastShabtzak()!.id] : '/shabtzak'">
          <span class="muted">שבצ"ק אחרון</span>
          @if (lastShabtzak(); as s) {
            <b class="sm">{{ s.title || 'שבצ"ק' }}</b>
            <span class="small muted">{{ fmt(s.date) }}</span>
          } @else { <b class="sm">—</b> }
        </a>
      </div>
    </div>
  `,
  styles: `
    .tile { display: flex; flex-direction: column; gap: 4px; text-decoration: none; color: var(--text); transition: border-color .15s; }
    .tile:hover { border-color: var(--accent); }
    .tile b { font-size: 2.2rem; font-weight: 800; line-height: 1.1; }
    .tile b.sm { font-size: 1.3rem; }
  `,
})
export class HomePage implements OnInit {
  private db = useDb();
  auth = inject(AuthService);
  fmt = formatDate;

  soldiers = signal(0);
  withMissing = signal(0);
  platoonBad = signal(0);
  platoonTotal = signal(0);
  lastShabtzak = signal<Shabtzak | null>(null);

  async ngOnInit() {
    const [so, it, sg, pl, sh] = await Promise.all([
      this.db.run(this.db.sb.from('soldiers').select('*').eq('active', true)),
      this.db.run(this.db.sb.from('equipment_items').select('*').eq('is_basic', true)),
      this.db.run(this.db.sb.from('signings').select('soldier_id,item_id,quantity')),
      this.db.run(this.db.sb.from('platoon_equipment').select('status')),
      this.db.run(
        this.db.sb.from('shabtzaks').select('*').order('date', { ascending: false }).order('created_at', { ascending: false }).limit(1),
      ),
    ]);
    const soldiers = (so ?? []) as Soldier[];
    const items = (it ?? []) as EquipmentItem[];
    const sigs = (sg ?? []) as Pick<Signing, 'soldier_id' | 'item_id' | 'quantity'>[];
    const qty = new Map(sigs.map((s) => [`${s.soldier_id}|${s.item_id}`, s.quantity]));
    this.soldiers.set(soldiers.length);
    this.withMissing.set(
      soldiers.filter((s) => items.some((i) => (qty.get(`${s.id}|${i.id}`) ?? 0) < i.required_qty)).length,
    );
    const pls = (pl ?? []) as Pick<PlatoonItem, 'status'>[];
    this.platoonTotal.set(pls.length);
    this.platoonBad.set(pls.filter((p) => p.status !== 'ok').length);
    this.lastShabtzak.set(((sh ?? []) as Shabtzak[])[0] ?? null);
  }
}
