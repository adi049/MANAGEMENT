-- ============================================================================
-- PHASE 5 · ISSUE-1 FIX — get_dashboard_stats() must respect members.status
-- LUNA MANAGEMENT · project fvfjqewbpsqjtdvsxmjs · OWNER-RUN — presented, NOT executed
--
-- Root cause (investigation-confirmed): the ACTIVE card counts members holding
-- a currently valid membership (ms.status + dates) but never looks at
-- members.status. deactivate_member() sets members.status='inactive' and
-- leaves the membership row untouched → the deactivated member still counted.
-- Same gap existed in the expiring_tomorrow sub-query.
--
-- DIFF VS THE LIVE DEFINITION — EXACTLY TWO ADDED LINES:
--   1) v_active_members  query: + and m.status = 'active'
--   2) v_expiring_tomorrow query: + and m.status = 'active'
-- Everything else is preserved byte-for-byte from the verified live body
-- (supabase/results/10-functions.csv): same name, same zero-arg signature,
-- same json return shape/keys, same expired_members / today_collection /
-- pending_amount logic, same security definer / plpgsql attributes.
-- CREATE OR REPLACE keeps the function's grants, owner and dependents.
-- No table, RLS, membership row, deactivate_member, or frontend change.
-- ============================================================================

create or replace function public.get_dashboard_stats()
returns json
language plpgsql
security definer
as $$
declare
  v_business_ids uuid[];
  v_total_members integer;
  v_active_members integer;
  v_expiring_tomorrow integer;
  v_expired_members integer;
  v_today_collection numeric;
  v_pending_amount numeric;
begin

  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  select array_agg(business_id)
  into v_business_ids
  from business_users
  where user_id = auth.uid();

  if v_business_ids is null then
    return json_build_object(
      'total_members', 0,
      'active_members', 0,
      'expiring_tomorrow', 0,
      'expired_members', 0,
      'today_collection', 0,
      'pending_amount', 0
    );
  end if;


  -- Total members

  select count(*)
  into v_total_members
  from members
  where business_id = any(v_business_ids);


  -- Active members
  -- Member is active if they have a current active membership
  -- [Phase 5 fix] ...and the member itself is not deactivated (members.status)

  select count(distinct m.id)
  into v_active_members
  from members m
  join memberships ms
    on ms.member_id = m.id
  where m.business_id = any(v_business_ids)
    and m.status = 'active'              -- [Phase 5 fix · ADDED LINE 1 of 2]
    and ms.status = 'active'
    and ms.start_date <= current_date
    and ms.end_date >= current_date;


  -- Expiring tomorrow

  select count(distinct ms.member_id)
  into v_expiring_tomorrow
  from memberships ms
  join members m
    on m.id = ms.member_id
  where m.business_id = any(v_business_ids)
    and m.status = 'active'              -- [Phase 5 fix · ADDED LINE 2 of 2]
    and ms.status = 'active'
    and ms.end_date = current_date + 1;


  -- Expired members

  select count(distinct m.id)
  into v_expired_members
  from members m
  join memberships ms
    on ms.member_id = m.id
  where m.business_id = any(v_business_ids)
    and ms.end_date < current_date
    and not exists (
      select 1
      from memberships newer
      where newer.member_id = m.id
        and newer.start_date > ms.start_date
        and newer.status = 'active'
        and newer.end_date >= current_date
    );


  -- Today's collection

  select coalesce(sum(p.amount), 0)
  into v_today_collection
  from payments p
  join members m
    on m.id = p.member_id
  where m.business_id = any(v_business_ids)
    and p.payment_status in ('paid', 'partial')
    and p.payment_date::date = current_date;


  -- Pending amount

  select coalesce(sum(
    greatest(
      ms.fee_amount - coalesce(
        (
          select sum(p.amount)
          from payments p
          where p.membership_id = ms.id
            and p.payment_status in ('paid', 'partial')
        ),
        0
      ),
      0
    )
  ), 0)
  into v_pending_amount
  from memberships ms
  join members m
    on m.id = ms.member_id
  where m.business_id = any(v_business_ids)
    and ms.status = 'active';


  return json_build_object(
    'total_members', v_total_members,
    'active_members', v_active_members,
    'expiring_tomorrow', v_expiring_tomorrow,
    'expired_members', v_expired_members,
    'today_collection', v_today_collection,
    'pending_amount', v_pending_amount
  );

end;
$$;


-- ============================================================================
-- VERIFICATION (SELECT-only · run AFTER the create-or-replace succeeds)
-- Proves: an inactive member is counted in NEITHER active_members NOR
-- expiring_tomorrow, while ACTIVE-status members with valid memberships
-- still are. Method: rpc result = old-rule count − inactive witnesses.
--
-- NOTE: the SQL Editor has no login context, so auth.uid() is NULL. STEP 1
-- sets it for this editor session only (set_config — changes no data).
-- ============================================================================

-- STEP 1 · tell this session who you are (one value to paste).
--   Find it with:  select user_id from public.business_users where role = 'owner';
select set_config('request.jwt.claim.sub', 'PASTE-OWNER-AUTH-USER-UUID-HERE', false);

-- STEP 2 · ACTIVE MEMBERS — expect: inactive_excluded_correctly = true.
--   With your current test data (1 inactive member holding a valid
--   membership) expect rpc = 0 and witness = 1.
with
  mine as (
    select array_agg(business_id) ids
    from public.business_users where user_id = auth.uid()
  ),
  old_rule as (  -- definition BEFORE the fix: no members.status check
    select count(distinct m.id)::int n
    from public.members m
    join public.memberships ms on ms.member_id = m.id
    where m.business_id = any((select ids from mine))
      and ms.status = 'active'
      and ms.start_date <= current_date
      and ms.end_date >= current_date
  ),
  witness as (   -- inactive members that still satisfy the membership predicate
    select count(distinct m.id)::int n
    from public.members m
    join public.memberships ms on ms.member_id = m.id
    where m.business_id = any((select ids from mine))
      and m.status = 'inactive'
      and ms.status = 'active'
      and ms.start_date <= current_date
      and ms.end_date >= current_date
  ),
  rpc as (select (public.get_dashboard_stats() ->> 'active_members')::int n)
select rpc.n          as rpc_active_members,
       old_rule.n     as old_rule_active_members,
       witness.n      as inactive_members_with_valid_membership,
       old_rule.n - witness.n as expected_active_members,
       rpc.n = old_rule.n - witness.n as inactive_excluded_correctly
from rpc, old_rule, witness;

-- STEP 3 · EXPIRING TOMORROW — expect: inactive_excluded_correctly = true.
with
  mine as (
    select array_agg(business_id) ids
    from public.business_users where user_id = auth.uid()
  ),
  old_rule as (
    select count(distinct ms.member_id)::int n
    from public.memberships ms
    join public.members m on m.id = ms.member_id
    where m.business_id = any((select ids from mine))
      and ms.status = 'active'
      and ms.end_date = current_date + 1
  ),
  witness as (
    select count(distinct ms.member_id)::int n
    from public.memberships ms
    join public.members m on m.id = ms.member_id
    where m.business_id = any((select ids from mine))
      and m.status = 'inactive'
      and ms.status = 'active'
      and ms.end_date = current_date + 1
  ),
  rpc as (select (public.get_dashboard_stats() ->> 'expiring_tomorrow')::int n)
select rpc.n          as rpc_expiring_tomorrow,
       old_rule.n     as old_rule_expiring_tomorrow,
       witness.n      as inactive_members_expiring_tomorrow,
       old_rule.n - witness.n as expected_expiring_tomorrow,
       rpc.n = old_rule.n - witness.n as inactive_excluded_correctly
from rpc, old_rule, witness;

-- STEP 4 (optional eyeball) · the exact members now excluded from ACTIVE.
select m.member_code, m.name, m.status as member_status, ms.end_date
from public.members m
join public.memberships ms on ms.member_id = m.id
where m.business_id in (select public.get_my_business_ids())
  and m.status = 'inactive'
  and ms.status = 'active'
  and ms.start_date <= current_date
  and ms.end_date >= current_date;
