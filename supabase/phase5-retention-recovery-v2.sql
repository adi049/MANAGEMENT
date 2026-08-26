-- ============================================================================
-- PHASE 5 · RECOVERY v2 — convergence from the ACTUAL PART-A state
-- LUNA MANAGEMENT · project fvfjqewbpsqjtdvsxmjs · PRESENTED FOR APPROVAL — NOT RUN
--
-- v2.1 fix (PART 0 only): the missing-object accumulator is now plain text
-- with text||text concatenation. The text[] form failed at runtime with
-- 22P02 "malformed array literal" because PostgreSQL resolves
-- `array || 'untyped literal'` as array||array (arraycat) — the literal is
-- then parsed as an array literal and must start with '{'. Bug was only on
-- the failure-reporting path; a complete foundation never executed it.
--
-- This file SUPERSEDES phase5-retention-recovery.sql · PART B — do NOT run
-- the old PART B: it was written against a simulated partial state that your
-- PART A output proved wrong (it assumed members/memberships were already
-- narrowed and would have left their legacy ALL — and direct client DELETE —
-- in place).
--
-- PART A ground truth (your run):
--   notifications : "…visible…"(SELECT) + "…updated…"(UPDATE)  → TARGET STATE
--   payments      : legacy ALL + new INSERT                    → needs SELECT,
--                     UPDATE, and the legacy ALL dropped
--   members       : legacy ALL only      → needs SELECT/INSERT/UPDATE, drop ALL
--   memberships   : legacy ALL only      → needs SELECT/INSERT/UPDATE, drop ALL
--
-- What this file does NOT do:
--   • does not touch tables, columns, constraints, indexes or functions
--     (PART 0 hard-aborts, naming anything missing, instead of recreating)
--   • does not touch notifications policies (already converged)
--   • creates no DELETE policy and no ALL policy — ever
--   • reads/writes no table data — pure DDL on pg_policy
-- Idempotent: every create is preceded by drop-policy-if-exists of the same
-- name, so re-running converges to the identical end state.
-- ============================================================================


-- ── PART 0 · PREFLIGHT — verifies the failed run's foundation exists ─────────
-- Aborts loudly (naming every missing object) if PARTs 1–3 of the migration
-- did not fully apply. If this raises, STOP and paste the message back.

do $$
declare
  missing text := '';
begin
  -- (a) FORCE RLS would break the owner-evaluation model for SECURITY DEFINER RPCs
  if exists (
    select 1 from pg_class
    where relnamespace = 'public'::regnamespace
      and relname in ('members','memberships','payments','notifications')
      and relforcerowsecurity
  ) then
    missing := missing || E'\n  - FORCE ROW LEVEL SECURITY set on a domain table';
  end if;

  -- (b) columns
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='members' and column_name='deactivated_at') then
    missing := missing || E'\n  - column members.deactivated_at';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='members' and column_name='archived_at') then
    missing := missing || E'\n  - column members.archived_at';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='businesses' and column_name='retention_days') then
    missing := missing || E'\n  - column businesses.retention_days';
  end if;

  -- (c) constraint + indexes
  if not exists (select 1 from pg_constraint where conname = 'businesses_retention_days_check') then
    missing := missing || E'\n  - constraint businesses_retention_days_check';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='members_inactive_retention_idx') then
    missing := missing || E'\n  - index members_inactive_retention_idx';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='members_archived_idx') then
    missing := missing || E'\n  - index members_archived_idx';
  end if;

  -- (d) the six Phase 5 functions
  if not exists (select 1 from pg_proc where pronamespace='public'::regnamespace and proname='deactivate_member') then
    missing := missing || E'\n  - function deactivate_member';
  end if;
  if not exists (select 1 from pg_proc where pronamespace='public'::regnamespace and proname='reactivate_member') then
    missing := missing || E'\n  - function reactivate_member';
  end if;
  if not exists (select 1 from pg_proc where pronamespace='public'::regnamespace and proname='get_archive_candidates') then
    missing := missing || E'\n  - function get_archive_candidates';
  end if;
  if not exists (select 1 from pg_proc where pronamespace='public'::regnamespace and proname='archive_member') then
    missing := missing || E'\n  - function archive_member';
  end if;
  if not exists (select 1 from pg_proc where pronamespace='public'::regnamespace and proname='restore_member') then
    missing := missing || E'\n  - function restore_member';
  end if;
  if not exists (select 1 from pg_proc where pronamespace='public'::regnamespace and proname='delete_member_permanently') then
    missing := missing || E'\n  - function delete_member_permanently';
  end if;

  if missing <> '' then
    raise exception 'RECOVERY v2 PART 0 — foundation incomplete (missing/unexpected):%', missing;
  end if;
end $$;


-- ── PART 1 · payments — add the 2 missing narrowed policies, normalize the ────
-- ── half-applied INSERT, then retire the legacy ALL (it grants direct DELETE) ─
-- Expressions are the canonical member-scoped form from the repaired v3 file
-- (identical shape to the payments USING clause — never the mangled double-IN
-- from the 08-policies.csv dump that caused 42883 uuid = boolean).

-- 1a) SELECT — missing per PART A
drop policy if exists "Payments are visible to their business" on public.payments;
create policy "Payments are visible to their business"
  on public.payments for select to authenticated
  using (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));

-- 1b) INSERT — exists per PART A (it must carry a type-valid expression or
--     Postgres could not have stored it); dropped and recreated so its
--     with_check is byte-identical to the canonical expression. Zero doubt.
drop policy if exists "Payments can be inserted by their business" on public.payments;
create policy "Payments can be inserted by their business"
  on public.payments for insert to authenticated
  with check (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));

-- 1c) UPDATE — missing per PART A (this was the 42883 failure point)
drop policy if exists "Payments can be updated by their business" on public.payments;
create policy "Payments can be updated by their business"
  on public.payments for update to authenticated
  using (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))))
  with check (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));

-- 1d) retire the legacy ALL — LAST, so payments is never left with fewer
--     privileges than the app has today at any point in this script.
drop policy if exists "Users can manage their payments" on public.payments;


-- ── PART 2 · members — create the 3 narrowed policies, then retire legacy ALL ─
-- Qual expressions copied verbatim from the live dump (08-policies.csv,
-- members row — that row is clean; only the payments row was mangled).

drop policy if exists "Members are visible to their business" on public.members;
create policy "Members are visible to their business"
  on public.members for select to authenticated
  using (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids));

drop policy if exists "Members can be inserted by their business" on public.members;
create policy "Members can be inserted by their business"
  on public.members for insert to authenticated
  with check (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids));

drop policy if exists "Members can be updated by their business" on public.members;
create policy "Members can be updated by their business"
  on public.members for update to authenticated
  using (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))
  with check (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids));

drop policy if exists "Users can manage their business members" on public.members;


-- ── PART 3 · memberships — create the 3 narrowed policies, retire legacy ALL ──

drop policy if exists "Memberships are visible to their business" on public.memberships;
create policy "Memberships are visible to their business"
  on public.memberships for select to authenticated
  using (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));

drop policy if exists "Memberships can be inserted by their business" on public.memberships;
create policy "Memberships can be inserted by their business"
  on public.memberships for insert to authenticated
  with check (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));

drop policy if exists "Memberships can be updated by their business" on public.memberships;
create policy "Memberships can be updated by their business"
  on public.memberships for update to authenticated
  using (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))))
  with check (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));

drop policy if exists "Users can manage their memberships" on public.memberships;


-- ── PART 4 · notifications — NOTHING to create (SELECT + UPDATE already ───────
-- ── converged per PART A). Single defensive no-op: retire the legacy ALL if ───
-- ── it somehow still exists. ────────────────────────────────────────────────

drop policy if exists "Users can manage their business notifications" on public.notifications;


-- ── PART 5 · VERIFICATION — SELECT-only; paste everything back ───────────────

-- V1) Final policy inventory on the four domain tables.
select tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
  and tablename in ('members','memberships','payments','notifications')
order by tablename, cmd, policyname;
-- EXPECT exactly 11 rows:
--   members       3  (SELECT,INSERT,UPDATE: "…are visible…","…can be inserted…","…can be updated…")
--   memberships   3  (same pattern)
--   payments      3  (same pattern)
--   notifications 2  (SELECT + UPDATE — the two already present)
-- Any row with cmd = ALL or cmd = DELETE here is a straggler — report it, do
-- not drop it yourself.

-- V2) Hard assertions — expect t across the board.
select
  (select count(*) from pg_policies where schemaname='public'
     and tablename in ('members','memberships','payments','notifications')) = 11                       as total_is_11,
  (select count(*) from pg_policies where schemaname='public' and tablename='members')       = 3       as members_is_3,
  (select count(*) from pg_policies where schemaname='public' and tablename='memberships')   = 3       as memberships_is_3,
  (select count(*) from pg_policies where schemaname='public' and tablename='payments')      = 3       as payments_is_3,
  (select count(*) from pg_policies where schemaname='public' and tablename='notifications') = 2       as notifications_is_2,
  not exists (select 1 from pg_policies where schemaname='public'
     and tablename in ('members','memberships','payments','notifications')
     and cmd in ('ALL','DELETE'))                                                                      as no_all_no_delete;

-- V3) Byte-level expression dump (confirms the canonical member-scoped form
--     everywhere, incl. the normalized payments INSERT with_check).
select tablename, policyname, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('members','memberships','payments')
order by tablename, cmd;

-- V4) Standing verification debt (unchanged by this file; re-captured here so
--     there is one paste-back with everything):
select relname, relrowsecurity, relforcerowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('members','memberships','payments','notifications')
order by 1;
-- expect relrowsecurity = t, relforcerowsecurity = f on all four.

select p.proname, r.rolname as owner, p.prosecdef as security_definer
from pg_proc p join pg_roles r on r.oid = p.proowner
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('deactivate_member','reactivate_member','get_archive_candidates',
                    'archive_member','restore_member','delete_member_permanently')
order by 1;
-- expect all six, owner = postgres (or supabase_admin), security_definer = t.

-- ============================================================================
-- END OF RECOVERY v2 — awaiting owner approval. Nothing above has been run.
-- ============================================================================
