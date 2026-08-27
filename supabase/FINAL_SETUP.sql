-- LUNA MANAGEMENT: external payments + reporting
-- Run once in the client Supabase SQL editor.

alter table public.payments
  add column if not exists payment_type text not null default 'online';

alter table public.payments
  drop constraint if exists payments_payment_type_check;

alter table public.payments
  add constraint payments_payment_type_check
  check (payment_type in ('online', 'external'));

create index if not exists payments_payment_type_idx
  on public.payments(payment_type);

create or replace function public.create_external_payment(
  p_member_id uuid,
  p_membership_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_payment_status text default 'paid',
  p_payment_date date default current_date,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment_id uuid;
  v_business_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select m.business_id
    into v_business_id
  from public.members m
  where m.id = p_member_id;

  if v_business_id is null then
    raise exception 'Member not found';
  end if;

  if not exists (
    select 1
    from public.business_users bu
    where bu.user_id = auth.uid()
      and bu.business_id = v_business_id
      and bu.role = 'owner'
  ) then
    raise exception 'Only the business owner can record external payments';
  end if;

  if p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  if p_payment_method not in ('cash', 'upi', 'card', 'other') then
    raise exception 'Invalid payment method';
  end if;

  if p_payment_status not in ('paid', 'partial', 'pending') then
    raise exception 'Invalid payment status';
  end if;

  if p_membership_id is not null and not exists (
    select 1
    from public.memberships ms
    where ms.id = p_membership_id
      and ms.member_id = p_member_id
  ) then
    raise exception 'Membership does not belong to this member';
  end if;

  insert into public.payments (
    member_id,
    membership_id,
    amount,
    payment_date,
    payment_method,
    payment_type,
    payment_status,
    notes
  )
  values (
    p_member_id,
    p_membership_id,
    p_amount,
    p_payment_date::timestamptz,
    p_payment_method,
    'external',
    p_payment_status,
    nullif(trim(p_notes), '')
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

revoke all on function public.create_external_payment(uuid, uuid, numeric, text, text, date, text) from public;
grant execute on function public.create_external_payment(uuid, uuid, numeric, text, text, date, text) to authenticated;
-- LUNA MANAGEMENT: business operations
-- Expenses, check-ins, seats and audit activity.
-- Run once in the Supabase SQL editor after Phase 6.

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  title text not null,
  category text not null default 'other',
  amount numeric(12,2) not null check (amount > 0),
  expense_date date not null default current_date,
  payment_method text not null default 'cash' check (payment_method in ('cash','upi','card','other')),
  note text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.member_checkins (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  checked_out_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  check (checked_out_at is null or checked_out_at >= checked_in_at)
);

create unique index if not exists member_checkins_one_open_idx
  on public.member_checkins(member_id)
  where checked_out_at is null;

create table if not exists public.seats (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  seat_code text not null,
  status text not null default 'available' check (status in ('available','occupied','reserved','maintenance')),
  member_id uuid references public.members(id) on delete set null,
  assigned_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  unique (business_id, seat_code)
);

create unique index if not exists seats_one_current_member_idx
  on public.seats(member_id)
  where member_id is not null and status in ('occupied','reserved');

create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  description text not null,
  created_at timestamptz not null default now()
);

create index if not exists expenses_business_date_idx on public.expenses(business_id, expense_date desc);
create index if not exists checkins_business_date_idx on public.member_checkins(business_id, checked_in_at desc);
create index if not exists seats_business_status_idx on public.seats(business_id, status);
create index if not exists activity_business_date_idx on public.activity_log(business_id, created_at desc);

alter table public.expenses enable row level security;
alter table public.member_checkins enable row level security;
alter table public.seats enable row level security;
alter table public.activity_log enable row level security;

drop policy if exists expenses_select on public.expenses;
drop policy if exists expenses_insert on public.expenses;
drop policy if exists expenses_delete on public.expenses;
drop policy if exists checkins_select on public.member_checkins;
drop policy if exists checkins_insert on public.member_checkins;
drop policy if exists checkins_update on public.member_checkins;
drop policy if exists checkins_delete on public.member_checkins;
drop policy if exists seats_select on public.seats;
drop policy if exists seats_insert on public.seats;
drop policy if exists seats_update on public.seats;
drop policy if exists seats_delete on public.seats;
drop policy if exists activity_select on public.activity_log;

create policy expenses_select on public.expenses for select to authenticated
using (exists (select 1 from public.business_users bu where bu.business_id = expenses.business_id and bu.user_id = auth.uid()));
create policy expenses_insert on public.expenses for insert to authenticated
with check (exists (select 1 from public.business_users bu where bu.business_id = expenses.business_id and bu.user_id = auth.uid()));
create policy expenses_delete on public.expenses for delete to authenticated
using (exists (select 1 from public.business_users bu where bu.business_id = expenses.business_id and bu.user_id = auth.uid() and bu.role = 'owner'));

create policy checkins_select on public.member_checkins for select to authenticated
using (exists (select 1 from public.business_users bu where bu.business_id = member_checkins.business_id and bu.user_id = auth.uid()));
create policy checkins_insert on public.member_checkins for insert to authenticated
with check (exists (select 1 from public.business_users bu where bu.business_id = member_checkins.business_id and bu.user_id = auth.uid()));
create policy checkins_update on public.member_checkins for update to authenticated
using (exists (select 1 from public.business_users bu where bu.business_id = member_checkins.business_id and bu.user_id = auth.uid()))
with check (exists (select 1 from public.business_users bu where bu.business_id = member_checkins.business_id and bu.user_id = auth.uid()));
create policy checkins_delete on public.member_checkins for delete to authenticated
using (exists (select 1 from public.business_users bu where bu.business_id = member_checkins.business_id and bu.user_id = auth.uid() and bu.role = 'owner'));

create policy seats_select on public.seats for select to authenticated
using (exists (select 1 from public.business_users bu where bu.business_id = seats.business_id and bu.user_id = auth.uid()));
create policy seats_insert on public.seats for insert to authenticated
with check (exists (select 1 from public.business_users bu where bu.business_id = seats.business_id and bu.user_id = auth.uid()));
create policy seats_update on public.seats for update to authenticated
using (exists (select 1 from public.business_users bu where bu.business_id = seats.business_id and bu.user_id = auth.uid()))
with check (exists (select 1 from public.business_users bu where bu.business_id = seats.business_id and bu.user_id = auth.uid()));
create policy seats_delete on public.seats for delete to authenticated
using (exists (select 1 from public.business_users bu where bu.business_id = seats.business_id and bu.user_id = auth.uid() and bu.role = 'owner'));

create policy activity_select on public.activity_log for select to authenticated
using (exists (select 1 from public.business_users bu where bu.business_id = activity_log.business_id and bu.user_id = auth.uid()));

-- Generic helper used by the app for auditable actions.
create or replace function public.log_activity(
  p_business_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if not exists (select 1 from public.business_users bu where bu.business_id = p_business_id and bu.user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;
  insert into public.activity_log(business_id, actor_user_id, action, entity_type, entity_id, description)
  values (p_business_id, auth.uid(), p_action, p_entity_type, p_entity_id, p_description)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.log_activity(uuid,text,text,uuid,text) from public;
grant execute on function public.log_activity(uuid,text,text,uuid,text) to authenticated;

-- Owner/staff can manage expenses; destructive expense deletion stays owner-only.
-- Check-in and seat permissions are intentionally business-scoped.

-- Cross-business safety for seat assignments and attendance.
create or replace function public.validate_operation_member_business()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_member_business uuid;
begin
  select business_id into v_member_business from public.members where id = new.member_id;
  if v_member_business is null or v_member_business <> new.business_id then
    raise exception 'Member does not belong to this business';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_checkin_member_business on public.member_checkins;
create trigger trg_validate_checkin_member_business
before insert or update on public.member_checkins
for each row execute function public.validate_operation_member_business();

drop trigger if exists trg_validate_seat_member_business on public.seats;
create trigger trg_validate_seat_member_business
before insert or update on public.seats
for each row execute function public.validate_operation_member_business();

alter table public.seats
  drop constraint if exists seats_status_member_consistency;
alter table public.seats
  add constraint seats_status_member_consistency
  check (
    (status = 'occupied' and member_id is not null)
    or (status in ('available','maintenance') and member_id is null)
    or status = 'reserved'
  );
