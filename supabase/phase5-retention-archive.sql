-- SUPERSEDED — DO NOT RUN. See the current verified/applied migration history in README.md.
-- ============================================================================
-- PHASE 5 — MEMBER RETENTION, ARCHIVE & SAFE PERMANENT DELETION
-- LUNA MANAGEMENT · project fvfjqewbpsqjtdvsxmjs · v2 (owner-requested corrections)
-- PRESENTED FOR APPROVAL — NOT EXECUTED BY THE ASSISTANT.
-- v3 note: the payments INSERT/UPDATE policy expressions carried a mangled
-- double-IN from the archived 08-policies.csv dump (innermost SELECT yielded a
-- boolean → uuid = boolean, 42883). Repaired to the member-scoped expression
-- used by the USING clause. If your run FAILED mid-file, use
-- phase5-retention-recovery.sql INSTEAD of re-running this file.
--
-- v2 corrections applied:
--   [1] delete_member_permanently is OWNER-ONLY (role='owner' in
--       business_users for that member's business). Staff cannot delete.
--       Archive/restore/reactivate stay business-scoped (owner OR staff),
--       matching the existing role model.
--   [2] NO backfill of deactivated_at from updated_at. Existing inactive
--       members keep deactivated_at = NULL and are therefore permanently
--       ineligible for archive/deletion by this system (all RPCs require
--       deactivated_at IS NOT NULL). Their retention clock can only start
--       with a real, post-migration deactivation.
--   [3] SECURITY DEFINER / RLS assumption is verified, not presumed:
--       PART 0 aborts if FORCE RLS is set on a domain table; PART 5 reports
--       function owner + prosecdef + relrowsecurity + relforcerowsecurity.
--
-- Legend: [SCHEMA] [RPC] [RLS] blocks are marked inline. FK facts verified by
-- the owner: memberships/payments/notifications.member_id → members CASCADE;
-- memberships.plan_id → plans SET NULL; payments.membership_id SET NULL;
-- members.business_id → businesses CASCADE.
-- ============================================================================


-- ── PART 0 · PREFLIGHT (aborts the whole run if the RLS assumption is false) ─
-- The Phase-4-narrowed policies trust that SECURITY DEFINER RPCs (created as
-- table owner, e.g. role postgres) evaluate RLS as the owner. That breaks only
-- if FORCE ROW LEVEL SECURITY is set — so verify it explicitly, up front.

do $$
begin
  if exists (
    select 1
    from pg_class
    where relnamespace = 'public'::regnamespace
      and relname in ('members', 'memberships', 'payments', 'notifications')
      and relforcerowsecurity
  ) then
    raise exception
      'FORCE ROW LEVEL SECURITY detected on a domain table — the OWNER-bypass assumption for SECURITY DEFINER RPCs does not hold. Aborting migration; do not continue.';
  end if;
end $$;


-- ── PART 1 · [SCHEMA] Columns, validation ────────────────────────────────────
-- NOTE: deliberately NO backfill. Pre-existing inactive members keep
-- deactivated_at = NULL and never become eligible (v2 correction 2).

alter table public.members
  add column if not exists deactivated_at timestamptz null;

alter table public.members
  add column if not exists archived_at timestamptz null;

alter table public.businesses
  add column if not exists retention_days integer not null default 90;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'businesses_retention_days_check'
  ) then
    alter table public.businesses
      add constraint businesses_retention_days_check check (retention_days >= 1);
  end if;
end $$;


-- ── PART 2 · [SCHEMA] Indexes (retention review lanes) ───────────────────────

create index if not exists members_inactive_retention_idx
  on public.members (business_id, deactivated_at)
  where status = 'inactive';

create index if not exists members_archived_idx
  on public.members (business_id, archived_at)
  where archived_at is not null;


-- ── PART 3 · [RPC] Lifecycle functions (SECURITY DEFINER) ────────────────────

-- (a) deactivate_member — [RPC REPLACE]: starts the durable retention clock.
--     archived_at is left untouched (remains NULL for never-archived members).
create or replace function public.deactivate_member(p_member_id uuid)
returns boolean
language plpgsql
security definer
as $$
begin
  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  update members
  set
    status = 'inactive',
    deactivated_at = now(),
    updated_at = now()
  where id = p_member_id
    and business_id in (
      select business_id
      from business_users
      where user_id = auth.uid()
    );

  if not found then
    raise exception 'Member not found or access denied';
  end if;

  return true;
end;
$$;

-- (b) reactivate_member — [RPC NEW]. Owner OR staff. Clears both timestamps.
create or replace function public.reactivate_member(p_member_id uuid)
returns boolean
language plpgsql
security definer
as $$
begin
  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  update members
  set
    status = 'active',
    deactivated_at = null,
    archived_at = null,
    updated_at = now()
  where id = p_member_id
    and status = 'inactive'
    and business_id in (select get_my_business_ids());

  if not found then
    raise exception 'Member not found, not inactive, or access denied';
  end if;

  return true;
end;
$$;

-- (c) get_archive_candidates — [RPC NEW]. Read-only. NULL deactivated_at rows
--     can never appear here (v2 correction 2).
create or replace function public.get_archive_candidates()
returns table (
  member_id uuid,
  member_code text,
  name text,
  phone text,
  photo_url text,
  deactivated_at timestamptz,
  archived_at timestamptz,
  days_inactive integer,
  retention_days integer,
  eligible_for_deletion boolean
)
language sql
stable
security definer
as $$
  select
    m.id,
    m.member_code,
    m.name,
    m.phone,
    m.photo_url,
    m.deactivated_at,
    m.archived_at,
    (current_date - m.deactivated_at::date)::integer,
    b.retention_days,
    true
  from members m
    join businesses b on b.id = m.business_id
  where m.business_id in (select get_my_business_ids())
    and m.status = 'inactive'
    and m.archived_at is null
    and m.deactivated_at is not null
    and m.deactivated_at <= now() - (b.retention_days * interval '1 day')
  order by m.deactivated_at asc;
$$;

-- (d) archive_member — [RPC NEW]. Owner OR staff. Requires inactive +
--     non-NULL clock + retention satisfied. Deletes nothing.
create or replace function public.archive_member(p_member_id uuid)
returns boolean
language plpgsql
security definer
as $$
begin
  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  update members m
  set
    archived_at = now(),
    updated_at = now()
  where m.id = p_member_id
    and m.status = 'inactive'
    and m.archived_at is null
    and m.deactivated_at is not null
    and m.deactivated_at <= now() - (
      (select b.retention_days from businesses b where b.id = m.business_id)
      * interval '1 day'
    )
    and m.business_id in (select get_my_business_ids());

  if not found then
    raise exception
      'Member is not eligible for archive (must be yours, inactive, and past the retention period)';
  end if;

  return true;
end;
$$;

-- (e) restore_member — [RPC NEW]. Owner OR staff. Un-archives only; the member
--     stays inactive. Reactivation is a separate explicit action.
create or replace function public.restore_member(p_member_id uuid)
returns boolean
language plpgsql
security definer
as $$
begin
  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  update members
  set
    archived_at = null,
    updated_at = now()
  where id = p_member_id
    and status = 'inactive'
    and archived_at is not null
    and business_id in (select get_my_business_ids());

  if not found then
    raise exception 'Archived member not found or access denied';
  end if;

  return true;
end;
$$;

-- (f) delete_member_permanently — [RPC NEW · OWNER-ONLY · v2 correction 1].
--     Gates, in order: authenticated → member belongs to caller's business →
--     caller's role = 'owner' → inactive + archived + real deactivation
--     timestamp + retention satisfied. Children (memberships, payments,
--     notifications) are removed by the VERIFIED ON DELETE CASCADE — not
--     deleted manually. Returns the photo path for client-side storage cleanup.
create or replace function public.delete_member_permanently(p_member_id uuid)
returns json
language plpgsql
security definer
as $$
declare
  v_business_id uuid;
  v_photo_path text;
begin
  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  -- 1) Business isolation: the member must belong to the caller's business.
  select m.business_id into v_business_id
  from members m
  where m.id = p_member_id
    and m.business_id in (select get_my_business_ids());

  if v_business_id is null then
    raise exception 'Member not found or access denied';
  end if;

  -- 2) OWNER-ONLY gate (v2): staff may archive/restore/reactivate, but never delete.
  if not exists (
    select 1
    from business_users
    where user_id = auth.uid()
      and business_id = v_business_id
      and role = 'owner'
  ) then
    raise exception 'Only the business owner can permanently delete members';
  end if;

  -- 3) Lifecycle eligibility: inactive + archived + REAL deactivation clock
  --    (NULL clocks — pre-migration members — are permanently ineligible).
  select nullif(m.photo_url, '')
  into v_photo_path
  from members m
    join businesses b on b.id = m.business_id
  where m.id = p_member_id
    and m.status = 'inactive'
    and m.archived_at is not null
    and m.deactivated_at is not null
    and m.deactivated_at <= now() - (b.retention_days * interval '1 day');

  if not found then
    raise exception
      'Member is not eligible for permanent deletion (must be archived, past the retention period, and have a recorded deactivation date)';
  end if;

  delete from members where id = p_member_id;

  return json_build_object('success', true, 'photo_path', v_photo_path);
end;
$$;


-- ── PART 4 · [RLS] Remove direct client DELETE (SELECT/INSERT/UPDATE kept) ───
-- Today cmd=ALL lets any authenticated session delete business rows directly,
-- bypassing the review flow. After this part, permanent deletion exists ONLY
-- through delete_member_permanently(). Qual expressions are copied VERBATIM
-- from the live policies (supabase/results/08-policies.csv).
-- Prerequisite verified by PART 0 (no FORCE RLS) and empirically by today's
-- working definer writes (create_member etc.), which already rely on
-- owner-evaluation of RLS.

-- members
drop policy if exists "Users can manage their business members" on public.members;
create policy "Members are visible to their business"
  on public.members for select to authenticated
  using (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids));
create policy "Members can be inserted by their business"
  on public.members for insert to authenticated
  with check (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids));
create policy "Members can be updated by their business"
  on public.members for update to authenticated
  using (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))
  with check (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids));

-- memberships
drop policy if exists "Users can manage their memberships" on public.memberships;
create policy "Memberships are visible to their business"
  on public.memberships for select to authenticated
  using (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));
create policy "Memberships can be inserted by their business"
  on public.memberships for insert to authenticated
  with check (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));
create policy "Memberships can be updated by their business"
  on public.memberships for update to authenticated
  using (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))))
  with check (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));

-- payments
drop policy if exists "Users can manage their payments" on public.payments;
create policy "Payments are visible to their business"
  on public.payments for select to authenticated
  using (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));
create policy "Payments can be inserted by their business"
  on public.payments for insert to authenticated
  with check (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));
create policy "Payments can be updated by their business"
  on public.payments for update to authenticated
  using (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))))
  with check (member_id IN ( SELECT members.id FROM members WHERE (members.business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))));

-- notifications (generated backend-only → SELECT + UPDATE for compatibility)
drop policy if exists "Users can manage their business notifications" on public.notifications;
create policy "Notifications are visible to their business"
  on public.notifications for select to authenticated
  using (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids));
create policy "Notifications can be updated by their business"
  on public.notifications for update to authenticated
  using (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids))
  with check (business_id IN ( SELECT get_my_business_ids() AS get_my_business_ids));

-- NO delete policies are created for members/memberships/payments/notifications.
-- plans keeps its existing ALL policy (direct UPDATE is in active use;
-- out of scope for this migration).
-- storage.objects policies are untouched this phase (path-scoping flag remains
-- a separate, owner-approved change).


-- ── PART 5 · RUN & PASTE BACK — verification (v2 correction 3) ───────────────

-- 5a) Columns / constraint / indexes
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'members'
  and column_name in ('deactivated_at', 'archived_at');

select column_name, column_default from information_schema.columns
where table_schema = 'public' and table_name = 'businesses' and column_name = 'retention_days';

select conname, pg_get_constraintdef(oid) from pg_constraint
where conname = 'businesses_retention_days_check';

select indexname from pg_indexes where schemaname = 'public'
  and indexname in ('members_inactive_retention_idx', 'members_archived_idx');

-- 5b) Function inventory + OWNER + definer flags (the assumption under test)
select p.proname, r.rolname as owner, p.prosecdef as security_definer, l.lanname
from pg_proc p
  join pg_roles r on r.oid = p.proowner
  join pg_language l on l.oid = p.prolang
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('deactivate_member','reactivate_member','get_archive_candidates',
                    'archive_member','restore_member','delete_member_permanently',
                    'create_member','renew_membership')   -- known-good definer writers, for comparison
order by 1;

-- 5c) RLS posture on domain tables (relrowsecurity must be true;
--     relforcerowsecurity MUST be false — PART 0 would have aborted otherwise)
select relname, relrowsecurity, relforcerowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('members','memberships','payments','notifications');

-- 5d) Final policy state (expect: SELECT/INSERT/UPDATE only; no DELETE rows)
select tablename, policyname, cmd from pg_policies
where schemaname = 'public'
  and tablename in ('members','memberships','payments','notifications')
order by tablename, cmd;

-- ============================================================================
-- ROLLBACK CONSIDERATIONS (documented, not automated)
--  • Policies: recreate the four original cmd=ALL policies by re-running the
--    original definitions (archived verbatim in supabase/results/08-policies.csv).
--  • Functions: re-run the original deactivate_member body from
--    supabase/results/10-functions.csv; drop the five new functions.
--  • Columns/indexes/constraint: dropping them destroys recorded timestamps —
--    skip unless you truly intend to abandon the feature.
--  NOTHING in this file has been executed by the assistant.
-- ============================================================================
