import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { useDb } from '../core/db';
import { AuthService } from '../core/auth.service';
import {
  Invite,
  Profile,
  ProfileStatus,
  ROLE_LABEL,
  Role,
  STATUS_LABEL,
} from '../core/models';
import { copyText, formatDate, formatDateTime, openWhatsapp } from '../core/share';

@Component({
  selector: 'app-admin',
  imports: [FormsModule],
  template: `
    <div class="page">
      <div class="page-head"><h1>ניהול משתמשים</h1></div>

      <div class="tabs">
        <button [class.active]="tab() === 'users'" (click)="tab.set('users')">
          משתמשים
          @if (pendingCount()) { <span class="badge warn">{{ pendingCount() }} ממתינים</span> }
        </button>
        <button [class.active]="tab() === 'invites'" (click)="tab.set('invites')">קישורי הזמנה</button>
      </div>

      @if (tab() === 'users') {
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>שם</th><th>מ"א</th><th>מייל</th><th>תפקיד</th><th>סטטוס</th><th></th></tr>
            </thead>
            <tbody>
              @for (p of sortedUsers(); track p.id) {
                <tr>
                  <td>{{ p.full_name }}</td>
                  <td class="num">{{ p.personal_number }}</td>
                  <td class="small" dir="ltr">{{ p.email }}</td>
                  <td>
                    <select [ngModel]="p.role" (ngModelChange)="setRole(p, $event)" [disabled]="p.id === me()">
                      @for (r of roles; track r) { <option [value]="r">{{ roleLabel[r] }}</option> }
                    </select>
                  </td>
                  <td>
                    <span class="badge" [class.ok]="p.status === 'approved'" [class.warn]="p.status === 'pending'"
                      [class.bad]="p.status === 'blocked'">{{ statusLabel[p.status] }}</span>
                  </td>
                  <td>
                    @if (p.id !== me()) {
                      <div class="row">
                        @if (p.status !== 'approved') {
                          <button class="btn sm primary" (click)="setStatus(p, 'approved')">אשר</button>
                        }
                        @if (p.status !== 'blocked') {
                          <button class="btn sm danger" (click)="setStatus(p, 'blocked')">חסום</button>
                        }
                      </div>
                    } @else { <span class="muted small">(אתה)</span> }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="empty">אין משתמשים</td></tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <div class="card stack" style="margin-bottom:14px">
          <h2>הזמנה חדשה</h2>
          <div class="row">
            <label class="field" style="flex:0 0 140px"><span>תפקיד</span>
              <select [(ngModel)]="newRole">
                @for (r of roles; track r) { <option [value]="r">{{ roleLabel[r] }}</option> }
              </select>
            </label>
            <label class="field grow"><span>הערה (למי ההזמנה)</span>
              <input [(ngModel)]="newNote" placeholder="למשל: ישראל ישראלי" />
            </label>
          </div>
          <div class="row">
            <button class="btn primary" (click)="createInvite()">צור קישור (בתוקף 7 ימים)</button>
          </div>
          <p class="muted small" style="margin:0">
            כל קישור טוב לשימוש אחד. אחרי ההרשמה המשתמש מחכה לאישור שלך בלשונית "משתמשים".
          </p>
        </div>

        <div class="table-wrap">
          <table>
            <thead><tr><th>הערה</th><th>תפקיד</th><th>נוצר</th><th>תוקף</th><th>מצב</th><th></th></tr></thead>
            <tbody>
              @for (i of invites(); track i.token) {
                <tr>
                  <td>{{ i.note || '—' }}</td>
                  <td>{{ roleLabel[i.role] }}</td>
                  <td class="small">{{ fmtDT(i.created_at) }}</td>
                  <td class="small">{{ fmtD(i.expires_at) }}</td>
                  <td>
                    @if (i.used_by) { <span class="badge ok">נוצל</span> }
                    @else if (isExpired(i)) { <span class="badge bad">פג תוקף</span> }
                    @else { <span class="badge warn">פתוח</span> }
                  </td>
                  <td>
                    <div class="row">
                      @if (!i.used_by && !isExpired(i)) {
                        <button class="btn sm" (click)="copyLink(i)">העתק</button>
                        <button class="btn sm wa" (click)="shareLink(i)">וואטסאפ</button>
                      }
                      <button class="btn sm ghost danger" (click)="deleteInvite(i)">מחק</button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="empty">אין הזמנות</td></tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class AdminPage implements OnInit {
  private db = useDb();
  private auth = inject(AuthService);

  roles: Role[] = ['soldier', 'commander', 'admin'];
  roleLabel = ROLE_LABEL;
  statusLabel = STATUS_LABEL;
  fmtD = formatDate;
  fmtDT = formatDateTime;

  tab = signal<'users' | 'invites'>('users');
  users = signal<Profile[]>([]);
  invites = signal<Invite[]>([]);
  newRole: Role = 'soldier';
  newNote = '';

  me = computed(() => this.auth.profile()?.id);
  pendingCount = computed(() => this.users().filter((u) => u.status === 'pending').length);
  sortedUsers = computed(() => {
    const order: Record<ProfileStatus, number> = { pending: 0, approved: 1, blocked: 2 };
    return [...this.users()].sort(
      (a, b) => order[a.status] - order[b.status] || a.full_name.localeCompare(b.full_name, 'he'),
    );
  });

  async ngOnInit() {
    await Promise.all([this.loadUsers(), this.loadInvites()]);
  }

  async loadUsers() {
    const d = await this.db.run(this.db.sb.from('profiles').select('*'));
    if (d) this.users.set(d as Profile[]);
  }

  async loadInvites() {
    const d = await this.db.run(
      this.db.sb.from('invites').select('*').order('created_at', { ascending: false }),
    );
    if (d) this.invites.set(d as Invite[]);
  }

  async setRole(p: Profile, role: Role) {
    const ok = await this.db.run(
      this.db.sb.from('profiles').update({ role }).eq('id', p.id).select(),
      'התפקיד עודכן',
    );
    if (ok) this.users.update((u) => u.map((x) => (x.id === p.id ? { ...x, role } : x)));
  }

  async setStatus(p: Profile, status: ProfileStatus) {
    const ok = await this.db.run(
      this.db.sb.from('profiles').update({ status }).eq('id', p.id).select(),
      status === 'approved' ? `${p.full_name} אושר` : `${p.full_name} נחסם`,
    );
    if (ok) this.users.update((u) => u.map((x) => (x.id === p.id ? { ...x, status } : x)));
  }

  link(i: Invite) {
    return `${location.origin}${location.pathname}#/join/${i.token}`;
  }

  isExpired(i: Invite) {
    return new Date(i.expires_at).getTime() < Date.now();
  }

  async createInvite() {
    const d = await this.db.run(
      this.db.sb
        .from('invites')
        .insert({ role: this.newRole, note: this.newNote.trim(), created_by: this.me() })
        .select()
        .single(),
    );
    if (!d) return;
    const inv = d as Invite;
    this.invites.update((l) => [inv, ...l]);
    this.newNote = '';
    await this.copyLink(inv);
  }

  async copyLink(i: Invite) {
    if (await copyText(this.link(i))) this.db.toast.ok('הקישור הועתק');
  }

  shareLink(i: Invite) {
    openWhatsapp(`הוזמנת למערכת פת"ן של המחלקה. להרשמה:\n${this.link(i)}`);
  }

  async deleteInvite(i: Invite) {
    const ok = await this.db.run(this.db.sb.from('invites').delete().eq('token', i.token).select());
    if (ok) this.invites.update((l) => l.filter((x) => x.token !== i.token));
  }
}
