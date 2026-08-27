-- ============================================================================
-- PHASE 4 BACKEND HARDENING — notifications + expiry read path
-- LUNA MANAGEMENT · verified live backend (project fvfjqewbpsqjtdvsxmjs)
--
-- Scope: EXACTLY two CREATE OR REPLACE FUNCTION bodies. Minimal predicate
-- additions only. No tables, no enums/constraint changes, no RLS/policy
-- changes, no other functions. CREATE OR REPLACE preserves owner, grants
-- and dependent objects (nothing is dropped).
--
-- Verified gaps being fixed (see supabase/results/10-functions.csv):
--   get_expiring_members:            filters ms.status='active' but NOT m.status
--   generate_membership_notifications:
--     payment_due block:             filters ms.status='active' but NOT m.status
--     expired block:                 filters NEITHER ms.status NOR m.status
--                                    (cancelled memberships could alert)
--
-- ROLLBACK: the original definitions are archived verbatim in
-- supabase/results/10-functions.csv — re-running them restores prior behavior.
-- ============================================================================


-- ── PART 1 · RUN THIS — the two function fixes ─────────────────────────────

-- 1a) get_expiring_members — same signature/return as live; one added predicate.
--     "Actually eligible for renewal reminders" = ACTIVE member + ACTIVE
--     membership ending within the window (ms filter was already present).
create or replace function public.get_expiring_members(p_days integer default 7)
returns table (
  member_id uuid,
  member_code text,
  name text,
  phone text,
  photo_url text,
  start_date date,
  end_date date,
  fee_amount numeric,
  days_remaining integer
)
language sql
security definer
as $$

  select
    m.id,
    m.member_code,
    m.name,
    m.phone,
    m.photo_url,
    ms.start_date,
    ms.end_date,
    ms.fee_amount,
    (ms.end_date - current_date)::integer
  from memberships ms
  join members m
    on m.id = ms.member_id
  where m.business_id in (
    select business_id
    from business_users
    where user_id = auth.uid()
  )
  and m.status = 'active'          -- <-- ADDED (was missing)
  and ms.status = 'active'
  and ms.end_date between current_date
                      and current_date + p_days
  order by ms.end_date asc;

$$;


-- 1b) generate_membership_notifications — same signature/body as live; three
--     added predicates. Deduplication (not exists) preserved unchanged.
create or replace function public.generate_membership_notifications()
returns void
language plpgsql
security definer
as $$

begin

  -- 1 DAY BEFORE EXPIRY

  insert into notifications (
    business_id,
    member_id,
    type,
    title,
    message,
    due_date
  )
  select
    m.business_id,
    m.id,
    'payment_due',
    'Payment Due Tomorrow',
    m.name || '''s membership expires tomorrow.',
    ms.end_date
  from memberships ms
  join members m on m.id = ms.member_id
  where ms.status = 'active'
    and m.status = 'active'          -- <-- ADDED: inactive members get no reminders
    and ms.end_date = current_date + interval '1 day'
    and not exists (
      select 1
      from notifications n
      where n.member_id = m.id
        and n.type = 'payment_due'
        and n.due_date = ms.end_date
    );


  -- EXPIRY DAY

  insert into notifications (
    business_id,
    member_id,
    type,
    title,
    message,
    due_date
  )
  select
    m.business_id,
    m.id,
    'expired',
    'Membership Expired',
    m.name || '''s membership has expired today.',
    ms.end_date
  from memberships ms
  join members m on m.id = ms.member_id
  where ms.status = 'active'         -- <-- ADDED: cancelled / already-expired never alert
    and m.status = 'active'          -- <-- ADDED: inactive members get no reminders
    and ms.end_date = current_date
    and not exists (
      select 1
      from notifications n
      where n.member_id = m.id
        and n.type = 'expired'
        and n.due_date = ms.end_date
    );

end;

$$;
-- Note: on end_date = current_date the row is still 'active' (the status flip
-- in update_membership_statuses covers end_date < current_date), so day-of
-- "expired" notifications still generate exactly once, and dedup is unchanged.


-- ── PART 2 · RUN & PASTE BACK — verification of the applied definitions ─────
-- (paste the full output to the assistant; it will be diffed against the
-- archived originals in supabase/results/)

select p.proname, p.prosecdef as security_definer, l.lanname as language,
       pg_get_function_arguments(p.oid) as args,
       pg_get_function_result(p.oid) as returns
from pg_proc p
join pg_language l on l.oid = p.prolang
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('generate_membership_notifications', 'get_expiring_members')
order by p.proname;

select p.proname, pg_get_functiondef(p.oid) as definition
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('generate_membership_notifications', 'get_expiring_members')
order by p.proname;


-- ── PART 3 · RUN & PASTE BACK — is notification generation scheduled? ────────
-- The publishable-key client cannot see this metadata, so it lives in this
-- file instead of being silently checked or silently created.

-- 3a) Is pg_cron installed at all?
select extname, extversion from pg_extension where extname = 'pg_cron';
--   → zero rows = pg_cron NOT enabled → automatic generation NOT scheduled.

-- 3b) Existing jobs touching either function (if 3a returned a row):
select jobid, jobname, schedule, command, active, database
from cron.job
where command ilike '%generate_membership_notifications%'
   or command ilike '%update_membership_statuses%';
--   → zero rows = no schedule yet.

-- 3c) Full job list for context (optional):
select jobid, jobname, schedule, active from cron.job;

-- Also check Dashboard → Database → Extensions (pg_cron enabled?) and
-- Dashboard → Edge Functions → (any scheduled function hitting these RPCs).
-- Supabase does not schedule database functions implicitly — if 3a/3b come
-- back empty, nothing calls generate_membership_notifications() on its own.
