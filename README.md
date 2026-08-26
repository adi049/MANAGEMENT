# LUNA MANAGEMENT — Membership Management Frontend

A premium, dark, production-grade SaaS frontend for membership-based businesses:
libraries, gyms, coaching institutes, training centers, clubs, academies,
coworking spaces and more. The product is fully generic — nothing is hard-coded
to any single business type.

**Stack:** React 18 + TypeScript · Vite 6 · React Router 6 · Supabase JS ·
Tailwind CSS 3 · Lucide icons.

---

## Current status — PHASE 1 ✅ · PHASE 2 ✅ · PHASE 3 ✅ · PHASE 4 ✅ · PHASE 5 (UI ✅ · DB applied ✅ · live UI verification pending)

**Phase 1:** project setup, Supabase client, auth context, login/signup/reset,
protected routes, business setup, app shell (sidebar/header/mobile nav),
dashboard shell, toasts, 404.

**Phase 2 — Members module:** directory (server-side search/filter/sort,
chunked load-more pagination), Add Member (person → membership → payment →
photo via existing RPCs), photo pipeline (private `member-photos` bucket,
signed URLs, compression), premium profile (current membership + progress,
history, payment ledger, masked Government ID), Edit Member, Renew +
Add Payment modals, Deactivate.

**Phase 3 — Plans + Payments + live Dashboard:**

| Area | State |
| --- | --- |
| Plans page — active/inactive cards, counts, created dates | ✅ |
| Add/Edit plan modal — validation, `create_plan`/`update_plan` RPCs; edits never touch snapshots | ✅ |
| Deactivate plan — `deactivate_plan` RPC with confirmation (never deletes) | ✅ |
| Plan pickers (Add Member + Renew) — dynamic via `get_active_plans()`; end-date preview via `calculate_membership_end_date()` | ✅ (since Phase 2) |
| Payments page — Today/Month/Pending cards (existing `get_dashboard_stats` + bounded month sum), filterable/sortable/paginated table, row → member profile | ✅ |
| Dashboard — live stats via `get_dashboard_stats`, attention list via `get_expiring_members(7)` | ✅ |
| Add Payment + Renewal — existing `create_payment` / `renew_membership` RPCs, profile refreshes in place | ✅ (since Phase 2) |

**Phase 4 — Notifications center + expiry management:**

| Area | State |
| --- | --- |
| `/notifications` — full Notification Center: list, filters (All / Unread / Payment due / Expired), read states, client-side load-more (25/page), mark one / mark all read | ✅ |
| Header bell — unread badge (`get_unread_notification_count`), recent dropdown with mark-as-read / open / view-member / view-all | ✅ |
| Dashboard — "Latest alerts" panel beside "Attention required"; attention rows now show plan name (bounded `get_current_membership` enrichment) + Renew quick action (deep link `?renew=1`) | ✅ |
| Member profile — `?renew=1` auto-opens the existing renewal modal; after renewal, stale `payment_due`/`expired` notifications for that member are resolved (marked read, never deleted) and the badge re-syncs | ✅ |
| Notification generation | 100% backend: `generate_membership_notifications` on pg_cron job `membership-daily-check` (`0 3 * * *` UTC, active — verified 2026-08-25; command body confirmation pending). The browser **never** generates notifications, uses no timers/intervals, and never duplicates expiry logic |
| Expiry source of truth | Backend only: `get_current_membership` (live-computed status), `get_expiring_members`, `calculate_membership_end_date` (UI preview only) |

**Phase 5 — Retention, archive & safe permanent deletion:**

| Area | State |
| --- | --- |
| Migration SQL (`supabase/phase5-retention-archive.sql`, **v3**) | historical — v2 run failed mid-PART-4; converged via the two files below instead |
| Foundation SQL (`supabase/phase5-foundation.sql`) — applies the 11 missing objects (3 columns, constraint, 2 indexes, 5 new functions) + the mandatory `deactivate_member` replacement (pre-Phase-5 body had no retention clock) | ✅ **applied by owner** (2026‑08‑25) |
| Recovery SQL (`supabase/phase5-retention-recovery-v2.sql`, v2.1) — policy convergence from the actual PART-A state: members/memberships/payments narrowed to SELECT/INSERT/UPDATE, legacy `ALL` retired, notifications already converged | ✅ **applied by owner** (2026‑08‑25) |
| `members.deactivated_at` / `members.archived_at`, `businesses.retention_days` (CHECK ≥ 1, default 90), lane indexes. **No backfill** — pre-migration inactive members keep NULL clocks and stay ineligible until a real re-deactivation | ✅ applied (foundation) |
| RPCs: `reactivate_member`, `get_archive_candidates`, `archive_member`, `restore_member`, `delete_member_permanently` (**owner-only**: role='owner' gate); updated `deactivate_member` (durable clock) | ✅ applied (foundation) |
| RLS hardening: `members/memberships/payments` `ALL` → split SELECT/INSERT/UPDATE; `notifications` SELECT/UPDATE; **no client DELETE** anywhere | ✅ applied (recovery-v2) |
| `/archive` page — Inactive (countdown) → Eligible (server-gated) → Archived lanes | ✅ built |
| Retention countdown/eligibility math (`src/lib/retention.ts`) — **instant-exact mirror of the backend rule** `now() >= deactivated_at + retention_days × 24h` (timestamptz semantics); replaces calendar-day arithmetic that could display/enable eligibility up to ~24h before the backend would accept it | ✅ fixed 2026‑08‑25 |
| Member profile — lifecycle card, state-dependent actions (Reactivate / Archive / Restore / Delete), Archived badge | ✅ built |
| Permanent delete — typed `DELETE` modal, optional CSV export first (member/memberships/payments; government ID excluded), photo-object cleanup after deletion with visible failure reporting | ✅ built |
| Directory hygiene — archived members excluded from directory, counts and expiry sort | ✅ built |
| Automatic deletion | ❌ by design — never; owner decides |

Settings page / deploy polish intentionally not built yet.

> ℹ️ **Verified/applied DB state** (owner-executed, 2026‑08‑25): foundation +
> recovery-v2 — all Phase 5 columns, constraint, indexes, RPCs and the narrowed
> RLS posture are live. **Remaining frontend verification** (distinct, still
> open): the in-browser live pass of the Phase 5 flows — deactivate → countdown
> → archive → restore → reactivate → owner-only permanent delete incl. cascade
> and photo cleanup — against real data in the preview.

---

## Run locally

```bash
npm install
cp .env.example .env.local      # then fill in your credentials
npm run dev                     # http://localhost:5173
```

Production build & preview:

```bash
npm run build
npm run preview
```

## Environment variables

| Variable | Description |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase Project URL (Project Settings → API) |
| `VITE_SUPABASE_ANON_KEY` | Public **anon / publishable** key — never the service-role key |

Missing variables → the app boots into a configuration screen instead of
sending requests nowhere. Placeholder values (as committed in the sandbox
`.env.local`) boot the UI visually with a gold "preview configuration" banner.

---

## Supabase backend integration (verified against the live project)

The backend already exists; this frontend only integrates with it. All names
below were verified by inspecting the live database (full dumps archived under
`supabase/results/`). **The frontend never creates or modifies tables,
functions or policies — database changes are out of scope by design.**

### Tables & ownership model

- `businesses` — `name`, **`business_type`** (text, *not* `type`; app values:
  `library | gym | coaching | training_center | club | academy | coworking |
  other`), `phone`, `email`, `address`, `created_at`. There is **no
  `owner_id` column**.
- `business_users` — join table `user_id × business_id` with
  `role ('owner' | 'staff')`. **Ownership/membership is derived from this
  table**, never supplied by the client.
- `members`, `memberships`, `plans`, `payments`, `notifications` — all carry
  the business's `id` foreign keys described in `supabase/results/`.
- Row Level Security on every domain table scopes access through the existing
  **`get_my_business_ids()`** function (returns the caller's business ids).
  Writes go through existing **SECURITY DEFINER RPCs**, which re-derive the
  business from `auth.uid()` server-side.

### Existing RPCs used by this frontend

| Area | Function |
| --- | --- |
| Business setup | `create_business(p_name, p_type, p_phone, p_email, p_address)` → businesses row; links the caller in `business_users` as `owner` server-side |
| Access scoping | `get_my_business_ids()` → setof uuid (used by RLS and services) |
| Members | `create_member` (server-generates `member_code`), `update_member`, `deactivate_member`, `search_members`, `get_member_profile`, `get_current_membership` |
| Memberships | `create_membership` (end date + fee/duration snapshot computed backend-side), `renew_membership` (chains start = latest end + 1, else today; records its payment row), `calculate_membership_end_date` (UI preview only — the backend is the date authority), `update_membership_statuses` |
| Plans | `create_plan`, `update_plan`, `deactivate_plan`, `get_active_plans` |
| Payments | `create_payment` |
| Dashboard | `get_dashboard_stats`, `get_expiring_members(p_days)` |
| Notifications center | `get_my_notifications`, `get_unread_notification_count`, `mark_notification_read`, generator `generate_membership_notifications` |

Storage: member photos live in the existing **private** `member-photos`
bucket; the frontend uploads via the Storage API and renders through
short-lived signed URLs.

Auth configuration expected in the Supabase project:

- **Email provider** enabled (Authentication → Providers).
- If email confirmations are ON, the signup flow shows a "confirm your email"
  state; redirect URLs should include your deployed origin (Authentication →
  URL Configuration → Redirect URLs).
- The frontend signs in via `signInWithPassword` and resets via
  `resetPasswordForEmail`.

---

## Architecture

```
src/
├── components/
│   ├── feedback/    # FullScreenLoader, ConfigRequired
│   ├── routing/     # RouteGuards (RequireAuth / RequireBusiness / GuestOnly…)
│   └── ui/          # Button, Input/Select/Textarea, Card, Badge, EmptyState, Logo
├── context/         # AuthContext (session+business), ToastContext
├── hooks/           # useDismiss (outside-click / Escape)
├── layouts/         # AppLayout, Sidebar (+mobile drawer), Header, BottomNav, nav meta
├── lib/             # supabase client, env config, constants, utils, validators
├── pages/           # auth/  setup/  dashboard/  misc/
├── services/        # auth.service.ts, business.service.ts — all Supabase calls live here
├── types/           # Domain types & service result contract
├── router.tsx       # Route table
└── App.tsx / main.tsx
```

Conventions:

- **Services are the only place Supabase is called** — components never import
  the client directly (AuthContext is the single exception for session events).
- **Raw backend errors never reach the UI** — services map them to safe copy
  and log technical detail to the console.
- **RLS is the authorization layer** — the client never supplies `owner_id`
  or `business_id`; ownership is derived server-side from `auth.uid()`.
- 8px spacing system, 150–200ms transitions, muted emerald/amber/rose/gold
  status language.

## Security notes

- Only the anon key is used; no service-role key exists anywhere in this repo.
- `.env.local` is git-ignored; `.env.example` documents required variables.
- Protected and guest routes redirect correctly; an expired/terminated session
  routes back to `/login` automatically via `onAuthStateChange`.
