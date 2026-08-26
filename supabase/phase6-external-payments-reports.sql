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
