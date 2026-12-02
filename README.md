# GYMFUEL CLUB

**Train. Scan. Reward.** A mobile-first protein wallet and rewards platform (PWA). Members buy protein, show their personal QR at partner gyms and fitness bars, the bartender scans it and hands out a portion; the visit and bonus points are recorded automatically. (Printed venue-poster check-ins are switched off: a photo of a poster could be shared.) Venue staff scan the member's reward QR from a dedicated venue app to redeem it. A super admin manages venues, campaigns, rewards, staff, analytics and fraud signals.

| App | Path | Who |
| --- | --- | --- |
| Customer app | `/home`, `/scan`, `/discover`, `/rewards`, `/activity`, `/profile` | Members |
| Venue app (separate PWA, own manifest) | `/staff`, `/staff/scan`, `/staff/activity`, `/staff/promotions`, `/staff/settings` | Venue staff & managers |
| Admin dashboard | `/admin/*` | Platform owner (super admin) |
| Venue check-in landing (target of the printed QR) | `/v/<token>` | Anyone. Login is required to confirm a check-in |

### Protein wallet (Push30-style)

- Members buy **protein packages** (portions per product) and **credits** in `/shop`; balances live in `/wallet`.
- `/wallet` shows a personal, rotating QR. The bartender scans it in the venue app (`/staff/c/<token>`) and taps **Give 1** (one portion) or charges credits for other goods from the venue's credit menu.
- Each product can be redeemable at all venues or only selected ones. **Admin → Settlement** shows what every venue handed out in a period (CSV export) for paying the venues.
- Payments run in **test mode** until a real payment provider is connected (Admin → Settings). Admins can also grant portions and credits manually.
- Product images: jar packshots shown in the shop, home, wallet and profile ("My protein" shelf). Bundled placeholders live in `public/products/`; upload real photos in Admin → Products.
- **Visits & bonuses:** when staff scan a member's QR and hand out a portion or charge credits, the visit is recorded automatically (once per venue per cooldown) with bonus points, first-visit bonus and referral activation. Members see visits and bonus rules in `/bonus`; the home screen stays focused on protein.
- Venues have **ratings and reviews**, **trainers** with their own pages and reviews. Only members who actually visited a venue can review it.

### Points economics (one currency)

Points are the only club currency (credits were retired). They are earned **only for portions the member paid for**, so rewards scale with revenue and can't be farmed.

| | Bronze | Silver | Gold | Elite |
| --- | --- | --- | --- | --- |
| Lifetime points to reach | 0 | 100 | 500 | 1000 |
| Points per portion (`membership_levels.points_per_scan`) | +1 | +2 | +3 | +4 |
| Value returned at **100 points = 1 portion** | 1% | 2% | 3% | 4% |

- Jar: 74 portions for 190 ₼ → 2.57 ₼ revenue per portion. At 100 points per portion the most a member can ever get back is 4% (Elite), i.e. ≤ 0.10 ₼ per paid portion even if a free portion is valued at the full retail price. The programme stays profitable as long as the gross margin per portion is above 4%.
- Referral: inviter and friend get 50 points each (= half a portion each) only after the friend has **paid** for an order and taken a portion: at most one portion (≈ 2.57 ₼, ≈ 1.4% of the friend's first 190 ₼ jar) per new paying customer. Fake accounts earn nothing.
- Points earned on portions that were themselves bought with points add a further ≤ 4% of 4% — negligible.
- Keep the redemption price at **≥ 100 points per portion**; lowering it to N points multiplies the cost by 100/N (e.g. 50 points → up to 8%). Extending a product's validity should cost points in the same proportion.
- Admin → Overview shows the points members hold and their value in portions (the programme's liability).

## Stack

- **Next.js 16** (App Router, Server Components, Server Actions), **React 19**, **TypeScript**, **Tailwind CSS 4**
- **Supabase**: Postgres, Auth (email/password, optional Google and phone OTP), Storage, Row Level Security
- `html5-qrcode` for camera scanning (rear camera, torch, manual fallback), `qrcode` for QR generation
- PWA: web manifest(s), service worker, offline page and installable icons

## Architecture & security

All sensitive logic runs **in Postgres as `SECURITY DEFINER` functions**. The frontend only calls them and never computes points, eligibility or redemption itself.

| Function | Purpose |
| --- | --- |
| `preview_venue(code)` | Resolve a venue QR or 8-char manual code; venue info, available rewards and check-in eligibility |
| `perform_check_in(code, lat, lng)` | Validates QR, account status, rate limit, cooldown (24 h rolling or calendar day), daily/weekly limits and optional GPS radius. Records the visit, writes points to the ledger, applies the first-visit bonus, unlocks campaign rewards (stock reserved atomically) and activates referrals. Concurrent scans are serialised per user with an advisory lock |
| `claim_points_reward(id)` | Spend points on a catalog reward (balance, level, stock and per-user checks) |
| `issue_reward_qr(user_reward_id)` | Issues a **cryptographically random, short-lived** redemption token (default 15 min) plus an 8-char backup code. The QR contains only `https://<app>/staff/redeem/<token>`, with no personal data |
| `staff_lookup_reward(token, venue)` | Staff-only validation → `VALID / REDEEMED / EXPIRED / QR_EXPIRED / WRONG_VENUE / INVALID` |
| `staff_redeem_reward(token, venue)` | One-time redemption. The row is locked with `SELECT … FOR UPDATE` and protected by a `UNIQUE(user_reward_id)` constraint, so parallel scans from several devices cannot double-redeem (tested with 4 concurrent calls: exactly one succeeds) |
| `admin_*`, `recalculate_levels`, `run_reward_maintenance` | Admin operations with audit logging; hourly expiry and "expires soon" notifications |

Other safeguards:

- **RLS on every table.** Customers see only their own data. Staff see only the venues they are assigned to. The super admin has global access. Venue QR tokens are never publicly listable.
- **Column-level grants.** Clients can only update `first_name, last_name, phone, avatar_url` on their profile and `is_read` on notifications. Balances, roles and statuses change only through functions.
- **Append-only points ledger** (`points_transactions`). The cached balance and membership level are updated by trigger and are never written directly.
- **Login brute-force protection** (`auth_attempts`): 5 failed logins per email or 20 per IP in 15 min lock further tries for 15 min; sign-ups and reset emails are limited to 5 per IP per hour. Lockouts are logged in Admin → Security.
- **Least privilege:** anonymous visitors can only call the few functions public pages need; security headers (no framing, strict referrer, camera/geolocation only for this site).
- **Rate limiting** (`rate_limit_events`) for check-ins, QR issuing, staff lookups and redemptions.
- **Fraud signals** (`security_events`): duplicate check-in attempts, invalid QR scans, GPS out of range, rate-limit hits, re-scans of redeemed rewards and double-redemption attempts. Shown in **Admin → Security** together with the audit log.
- Referral abuse checks: no self-referral, no shared phone or email, one referral per invitee, and the bonus is granted only after the invitee's first *valid* check-in.
- Unique email (Supabase Auth) and unique phone (DB index plus server-side check). Password reset signs out other sessions. The "Remember me" checkbox controls session-cookie persistence.

### Data model

`profiles, venues, venue_qr_codes, venue_staff, campaigns, campaign_venues, rewards, user_rewards, reward_redemptions, check_ins, points_transactions, membership_levels, referrals, notifications, platform_settings, audit_logs, security_events, rate_limit_events`. See `supabase/migrations/`.

## Run locally

Requirements: Node 20+, Docker (for the local Supabase stack).

```bash
npm install
npx supabase start            # starts Postgres/Auth/Storage, applies migrations + seed
cp .env.example .env.local    # paste the API URL, anon key and service_role key printed by `supabase start`
node --env-file=.env.local scripts/create-demo-users.mjs
npm run dev                   # http://localhost:3000
```

Demo accounts (password `GymFuel2026!`):

| Email | Role |
| --- | --- |
| `admin@gymfuel.demo` | Super admin → `/admin` |
| `bar@gymfuel.demo` | Manager of **FUEL BAR Nizami** → `/staff` |
| `member@gymfuel.demo` | Customer → `/home` |

The seed creates 4 venues in Baku, the **FREE PROTEIN SHAKE** campaign (first check-in at FUEL BAR, 1 per user, expires 7 days after unlocking, redeemable only at that venue), an **IRON WELCOME** 100-point bonus, and a points catalog (creatine sample, electrolyte drink, 20% discount for Silver+).

To try the full flow on one computer, open `/admin/venues/<id>` and copy the venue's manual code. Then, as a new customer, open `/v/<code>` (or scan the printed QR with a phone), check in, open the reward and show its QR. As the staff account, open `/staff/scan` and scan it or type the backup code.

> Camera access requires HTTPS (or `localhost`). To test on a real phone, deploy, or use a tunnel such as `cloudflared`/`ngrok`.

## Deploy

1. Create a Supabase project. Easiest: open **SQL Editor → New query**, paste the whole of `supabase/setup.sql` (all migrations + demo data + pg_cron schedule) and click **Run**, once. Alternative with the CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`, then run `supabase/seed.sql` in the SQL editor.
   Projects created from an older `setup.sql` run `supabase/update-002.sql` once instead, then `supabase/update-003.sql` … `update-012.sql` in order.
2. In Supabase → Authentication → URL configuration, set the **Site URL** to your domain and add `https://<domain>/**` to the redirect URLs.
3. Optional:
   - Enable the **pg_cron** extension and re-run the last `do $$ … $$` block of `20261128000002_functions.sql` to schedule hourly reward expiry and expiring-soon notifications.
   - Enable the Google provider and set `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true`.
   - Configure an SMS provider and set `NEXT_PUBLIC_ENABLE_PHONE_OTP=true`.
4. Deploy the Next.js app (for example on Vercel) with the variables from `.env.example`. `SUPABASE_SERVICE_ROLE_KEY` is server-only.
5. Make your account super admin by registering and then running this in the SQL editor:
   `update profiles set role = 'super_admin' where email = 'you@example.com';`

## Installing as an app

- **Customers:** open the site → Share → *Add to Home Screen* (iOS), or *Install app* (Android/Chrome). It starts at `/home`.
- **Venue phone:** log in with the staff account, open `/staff` → *Add to Home Screen*. It installs as **GYMFUEL Venue** with its own icon, starts on the venue dashboard and stays scoped to `/staff`.

## Scripts

| Command | |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript) |
| `npx supabase db reset` | Re-create the local DB from migrations and seed |
