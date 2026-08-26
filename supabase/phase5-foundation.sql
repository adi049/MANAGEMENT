-- ============================================================================
-- PHASE 5 · FOUNDATION — applies EXACTLY the objects your corrected PART 0
-- reported missing (project fvfjqewbpsqjtdvsxmjs · PRESENTED FOR APPROVAL)
--
-- Run this file FIRST, alone. Do NOT run recovery PARTs 1–5 until this file
-- is applied and its PART F5 verification is pasted back and acknowledged.
--
-- Missing per PART 0 (11 objects): 3 columns, 1 constraint, 2 indexes,
-- 5 functions. Plus ONE mandatory companion explained below.
-- Guards: every object is `if not exists` / `create or replace` — this file
-- is safe to run repeatedly and converges to the same end state.
-- Execution order matters: columns/constraint/indexes come before functions
-- because get_archive_candidates is language-SQL and is parse-validated
-- against those columns at creation time (check_function_bodies).
-- NO BACKFILL (standing Phase 5 rule): pre-existing inactive members keep
-- deactivated_at = NULL and stay permanently ineligible.
-- ============================================================================


-- ── PART F1 · columns (missing #1–3) ─────────────────────────────────────────

alter table public.members
  add column if not exists deactivated_at timestamptz null;

alter table public.members
  add column if not exists archived_at timestamptz null;

alter table public.businesses
  add column if not exists retention_days integer not null default 90;


-- ── PART F2 · constraint (missing #4) ────────────────────────────────────────

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'businesses_retention_days_check'
  ) then
    alter table public.businesses
      add constraint businesses_retention_days_check check (retention_days >= 1);
  end if;
end $$;


-- ── PART F3 · indexes (missing #5–6) ─────────────────────────────────────────

create index if not exists members_inactive_retention_idx
  on public.members (business_id, deactivated_at)
  where status = 'inactive';

create index if not exists members_archived_idx
  on public.members (business_id, archived_at)
  where archived_at is not null;


-- ── PART F4 · functions (missing #7–11, plus the mandatory companion) ────────
-- MANDATORY COMPANION — deactivate_member: NOT missing per PART 0, but the
-- live copy is the PRE-Phase-5 original (verified in 10-functions.csv): it
-- sets status='inactive', updated_at=now() and NEVER sets deactivated_at.
-- With the columns newly added, leaving that body in place would start every
-- future deactivation with a NULL clock → permanent ineligibility → the whole
-- retention/archive/delete chain would silently never fire. Signature of the
-- live function is (p_member_id uuid) — identical name and type to the Phase 5
-- body — so CREATE OR REPLACE is legal (no DROP, no overload). The new body is
-- the same function with one added assignment: deactivated_at = now().

-- (a) deactivate_member — [REPLACE of the pre-existing body]. Starts the
--     durable retention clock. archived_at is left untouched.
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

-- (b) reactivate_member — [NEW · missing #7]. Owner OR staff. Clears both
--     timestamps.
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

-- (c) get_archive_candidates — [NEW · missing #8]. Read-only. NULL
--     deactivated_at rows can never appear here.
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

-- (d) archive_member — [NEW · missing #9]. Owner OR staff. Requires inactive +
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

-- (e) restore_member — [NEW · missing #10]. Owner OR staff. Un-archives only;
--     the member stays inactive.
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

-- (f) delete_member_permanently — [NEW · missing #11 · OWNER-ONLY].
--     Gates, in order: authenticated → member belongs to caller's business →
--     caller's role = 'owner' → inactive + archived + real deactivation
--     timestamp + retention satisfied. Children (memberships, payments,
--     notifications) are removed by the VERIFIED ON DELETE CASCADE. Returns
--     the photo path for client-side storage cleanup.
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

  -- 2) OWNER-ONLY gate: staff may archive/restore/reactivate, never delete.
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


-- ── PART F5 · VERIFICATION — SELECT-only; paste everything back ──────────────

-- F5a) Columns — expect exactly 3 rows.
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'members' and column_name in ('deactivated_at','archived_at'))
    or (table_name = 'businesses' and column_name = 'retention_days'))
order by 1, 2;

-- F5b) Constraint — expect 1 row: (retention_days >= 1).
select conname, pg_get_constraintdef(oid) as definition
from pg_constraint where conname = 'businesses_retention_days_check';

-- F5c) Indexes — expect 2 rows.
select indexname from pg_indexes
where schemaname = 'public'
  and indexname in ('members_inactive_retention_idx','members_archived_idx')
order by 1;

-- F5d) Functions + owner + definer flags — expect 6 rows, security_definer = t.
select p.proname, r.rolname as owner, p.prosecdef as security_definer
from pg_proc p join pg_roles r on r.oid = p.proowner
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('deactivate_member','reactivate_member','get_archive_candidates',
                    'archive_member','restore_member','delete_member_permanently')
order by 1;

-- F5e) Proof the companion replacement landed — expect one row, true.
select pg_get_functiondef('public.deactivate_member(uuid)'::regprocedure)
         ilike '%deactivated_at = now()%' as deactivate_member_sets_retention_clock;

-- ============================================================================
-- END OF FOUNDATION — awaiting owner run, then paste F5a–F5e back.
-- Do NOT proceed to recovery PARTs 1–5 until F5 output is acknowledged.
-- ============================================================================
