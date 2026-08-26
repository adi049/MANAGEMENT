-- ============================================================================
-- PHASE 5 — RECOVERY after the failed v2 run (uuid = boolean, 42883)
-- ███ SUPERSEDED — DO NOT RUN. PART A of this file was already used; the
-- diagnosis below (members/memberships narrowed, payments SELECT present,
-- notifications untouched) was DISPROVED by your actual PART-A output.
-- Use phase5-retention-recovery-v2.sql (v2.1) instead — it converges from the
-- real state. Kept here for provenance only.
-- ============================================================================
--
-- DIAGNOSIS (reproduced on a local Postgres with the verified schema):
--   v2 PART 4 copied the payments with_check expression VERBATIM from the
--   archived 08-policies.csv dump. That dump text contains a mangled double-IN
--   whose innermost SELECT yields a BOOLEAN:
--
--     member_id IN ( SELECT members.id FROM members WHERE
--       (members.business_id IN ( SELECT members.business_id IN ( SELECT … ))))
--                                      ┗━━━━━━━━ boolean yields uuid = boolean
--
--   Postgres rejects it at CREATE POLICY. The failed statement was:
--   create policy "Payments can be inserted by their business" …
--
-- WHAT YOUR PARTIAL RUN ALREADY APPLIED (everything BEFORE that statement):
--   ✓ PART 0 preflight                 (do-block, no objects)
--   ✓ members.deactivated_at           ✓ members.archived_at
--   ✓ businesses.retention_days        ✓ businesses_retention_days_check
--   ✓ members_inactive_retention_idx   ✓ members_archived_idx
--   ✓ ALL 6 functions (deactivate/reactivate/get_archive_candidates/
--     archive/restore/delete_member_permanently — owner-only delete included)
--   ✓ members policies narrowed (old ALL dropped; SELECT+INSERT+UPDATE created)
--   ✓ memberships policies narrowed (same)
--   ✗ payments: old ALL dropped; SELECT created; INSERT/UPDATE missing  ← GAP
--   ✗ notifications: still has the old cmd=ALL policy                   ← GAP
--
-- This file: PART A = read-only state report (run & paste back).
--            PART B = guarded statements that apply ONLY the missing pieces
--                     (existence-checked; safe to run repeatedly).
--            PART C = post-verification (paste back).
-- ============================================================================


-- ── PART A · CURRENT STATE REPORT (SELECT-ONLY — changes nothing) ───────────

-- A1) New columns present?
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'members' and column_name in ('deactivated_at','archived_at'))
    or (table_name = 'businesses' and column_name = 'retention_days'))
order by 1, 2;
-- expect: members.archived_at, members.deactivated_at (timestamptz, nullable),
--         businesses.retention_days (integer, not null, default 90)

-- A2) Phase 5 functions present?
select proname from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('deactivate_member','reactivate_member','get_archive_candidates',
                  'archive_member','restore_member','delete_member_permanently')
order by 1;
-- expect: all six

-- A3) Indexes present?
select indexname from pg_indexes
where schemaname = 'public'
  and indexname in ('members_inactive_retention_idx','members_archived_idx');
-- expect: both

-- A4) Current policy posture (the heart of the incident)
select tablename, policyname, cmd from pg_policies
where schemaname = 'public'
  and tablename in ('members','memberships','payments','notifications')
order by tablename, cmd, policyname;
-- expect post-incident state:
--   members      → 3 policies (visible/inserted/updated), no ALL, no DELETE
--   memberships  → 3 policies (visible/inserted/updated), no ALL, no DELETE
--   payments     → only "Payments are visible to their business" (SELECT)
--   notifications→ "Users can manage their business notifications" (ALL) — STILL PRESENT

-- A5) RLS flags (members of the earlier verification request)
select c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('members','memberships','payments','notifications');
-- expect relrowsecurity = t everywhere; relforcerowsecurity = f everywhere

-- A6) Function owners + definer flags (requested verification)
select p.proname, r.rolname as owner, p.prosecdef as security_definer
from pg_proc p join pg_roles r on r.oid = p.proowner
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('deactivate_member','reactivate_member','get_archive_candidates',
                    'archive_member','restore_member','delete_member_permanently',
                    'get_my_business_ids')
order by 1;


-- ── PART B · RECOVERY — applies only what the failed run missed ──────────────
-- Every creation is existence-guarded; every drop is if-exists. Re-running
-- this file is a no-op. Nothing else in the database is touched.

-- B0) Preflight (same as original — abort loudly if FORCE RLS is anywhere):
do $$
begin
  if exists (
    select 1 from pg_class
    where relnamespace = 'public'::regnamespace
      and relname in ('members','memberships','payments','notifications')
      and relforcerowsecurity
  ) then
    raise exception 'FORCE ROW LEVEL SECURITY detected — aborting recovery.';
  end if;
end $$;

-- B1) payments SELECT — normally already created by the partial run; guarded.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'payments'
      and policyname = 'Payments are visible to their business'
  ) then
    execute 'create policy "Payments are visible to their business" on public.payments
      for select to authenticated
      using (member_id in ( select members.id from members
        where (members.business_id in ( select get_my_business_ids()))))';
  end if;
end $$;

-- B2) payments INSERT — THE FAILED STATEMENT, with the corrected expression
--     (member-scoped; identical scope to the working USING clause).
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'payments'
      and policyname = 'Payments can be inserted by their business'
  ) then
    execute 'create policy "Payments can be inserted by their business" on public.payments
      for insert to authenticated
      with check (member_id in ( select members.id from members
        where (members.business_id in ( select get_my_business_ids()))))';
  end if;
end $$;

-- B3) payments UPDATE — corrected expression on both sides.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'payments'
      and policyname = 'Payments can be updated by their business'
  ) then
    execute 'create policy "Payments can be updated by their business" on public.payments
      for update to authenticated
      using (member_id in ( select members.id from members
        where (members.business_id in ( select get_my_business_ids()))))
      with check (member_id in ( select members.id from members
        where (members.business_id in ( select get_my_business_ids()))))';
  end if;
end $$;

-- B4) notifications — drop the remaining legacy ALL policy (idempotent),
--     then create the two narrowed policies (guarded).
drop policy if exists "Users can manage their business notifications" on public.notifications;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'notifications'
      and policyname = 'Notifications are visible to their business'
  ) then
    execute 'create policy "Notifications are visible to their business" on public.notifications
      for select to authenticated
      using (business_id in ( select get_my_business_ids()))';
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'notifications'
      and policyname = 'Notifications can be updated by their business'
  ) then
    execute 'create policy "Notifications can be updated by their business" on public.notifications
      for update to authenticated
      using (business_id in ( select get_my_business_ids()))
      with check (business_id in ( select get_my_business_ids()))';
  end if;
end $$;

-- NOTE on intent: after recovery, the four tables share one posture —
-- SELECT/INSERT/UPDATE business-scoped, and NO direct client DELETE.
-- Permanent deletion flows only through delete_member_permanently() (owner-only).

-- ── PART C · POST-RECOVERY VERIFICATION (SELECT-only; paste back) ────────────

select tablename, policyname, cmd from pg_policies
where schemaname = 'public'
  and tablename in ('members','memberships','payments','notifications')
order by tablename, cmd, policyname;
-- expect exactly:
--   members: SELECT/INSERT/UPDATE          (3 rows)
--   memberships: SELECT/INSERT/UPDATE      (3 rows)
--   payments: SELECT/INSERT/UPDATE         (3 rows)
--   notifications: SELECT/UPDATE           (2 rows)
--   total 11 rows; NO cmd=ALL anywhere; NO DELETE policy anywhere.

-- ============================================================================
-- END OF RECOVERY — awaiting owner approval.
-- ============================================================================
