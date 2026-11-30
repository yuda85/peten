# פת"ן – ניהול מחלקה

Angular 22 + Supabase. RTL, dark mode, deploys to GitHub Pages.

**Modules:** שבצ"ק (drag & drop, WhatsApp share) · החתמות ציוד (basic kit, missing report) · צהוב בעיניים (platoon equipment) · חיילים (bulk import) · ניהול משתמשים (invite links, admin approval).

## One-time setup

1. **Supabase** – create a free project at https://supabase.com.
   - SQL Editor → run `supabase/schema.sql`, then `supabase/002_admin_email.sql`, then `supabase/003_platoon_gear.sql`, then `supabase/004_equipment_list.sql`, then `supabase/005_self_signings.sql`.
   - Set the admin email (kept out of git):
     `insert into public.app_settings(key, value) values ('admin_email', 'you@example.com') on conflict (key) do update set value = excluded.value;`
   - Authentication → Providers → Email: enabled. (Optional: turn off "Confirm email" for faster sign-up.)
   - Authentication → URL Configuration → Site URL: `https://yuda85.github.io/peten/` (add `http://localhost:4200` to Redirect URLs for local dev).
   - Project Settings → API: copy **Project URL** + **anon public** key into `src/app/config.ts`.
   - Never commit the database password or the `service_role` key.
2. **GitHub Pages** – repo Settings → Pages → Source: **GitHub Actions**.
3. Open the site and register with the admin email on the login screen – that account becomes **admin**. Everyone else needs an invite link (ניהול → קישורי הזמנה) and admin approval.

## Roles

| Role | Can |
|------|-----|
| אדמין | everything + invites, approve/block users, change roles |
| מפקד | edit שבצ"ק, החתמות, צהוב בעיניים, חיילים |
| חייל | view only |

Enforced server-side by Postgres Row Level Security.

## Local dev

```
npm install
npm start          # http://localhost:4200
npm run build
```

## Deploy

Push to `main` → GitHub Actions builds and publishes to Pages (`.github/workflows/deploy.yml`).

## Import soldiers

חיילים → ייבוא רשימה. One line per soldier: `שם מלא, מספר אישי, טלפון, תפקיד` (phone/role optional; paste from Excel works). Existing personal numbers get updated.
