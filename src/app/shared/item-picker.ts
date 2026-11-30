import { Component, computed, input, output, signal } from '@angular/core';
import { EquipmentItem } from '../core/models';

export interface PickResult {
  /** Existing catalog item, or null when the user chose to create a new one. */
  item: EquipmentItem | null;
  name: string;
}

/** Autocomplete over the equipment catalog. Works on mobile (no <datalist>). */
@Component({
  selector: 'app-item-picker',
  template: `
    <div class="picker">
      <input
        [value]="text()"
        (input)="text.set($any($event.target).value); open.set(true); active.set(0)"
        (focus)="open.set(true)"
        (blur)="open.set(false)"
        (keydown)="key($event)"
        [placeholder]="placeholder()"
        autocomplete="off"
      />
      @if (open() && options().length) {
        <ul class="menu" role="listbox">
          @for (o of options(); track $index; let i = $index) {
            <li
              role="option"
              [class.on]="i === active()"
              (mousedown)="$event.preventDefault(); choose(o)"
              (mouseenter)="active.set(i)"
            >
              @if (o.item) {
                <span>{{ o.item.name }}</span>
                <span class="muted small">{{ o.item.category }}{{ o.item.is_basic ? ' · בסיס' : '' }}</span>
              } @else {
                <span>+ פריט חדש: <b>{{ o.name }}</b></span>
              }
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    :host { display: block; flex: 2 1 180px; min-width: 0; }
    .picker { position: relative; }
    .picker input { width: 100%; }
    .menu {
      position: absolute; inset-inline: 0; top: calc(100% + 4px); z-index: 30;
      margin: 0; padding: 4px; list-style: none; max-height: 280px; overflow: auto;
      background: var(--card); border: 1px solid var(--border); border-radius: 10px;
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.3);
    }
    .menu li {
      display: flex; justify-content: space-between; gap: 8px; align-items: baseline;
      padding: 8px 10px; border-radius: 6px; cursor: pointer;
    }
    .menu li.on { background: var(--card-2); }
  `,
})
export class ItemPicker {
  items = input.required<EquipmentItem[]>();
  allowCreate = input(false);
  placeholder = input('חפש פריט מהרשימה…');
  picked = output<PickResult>();

  text = signal('');
  open = signal(false);
  active = signal(0);

  options = computed<PickResult[]>(() => {
    const q = this.text().trim();
    const all = this.items();
    const list = q ? all.filter((i) => i.name.includes(q) || i.category.includes(q)) : all;
    const out: PickResult[] = list.slice(0, 40).map((item) => ({ item, name: item.name }));
    if (this.allowCreate() && q && !all.some((i) => i.name.trim() === q)) out.push({ item: null, name: q });
    return out;
  });

  key(e: KeyboardEvent) {
    const n = this.options().length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.open.set(true);
      this.active.set(n ? (this.active() + 1) % n : 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.active.set(n ? (this.active() - 1 + n) % n : 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const o = this.options()[this.active()];
      if (o && this.open()) this.choose(o);
    } else if (e.key === 'Escape') {
      this.open.set(false);
    }
  }

  choose(o: PickResult) {
    this.picked.emit(o);
    this.text.set('');
    this.open.set(false);
    this.active.set(0);
  }
}
