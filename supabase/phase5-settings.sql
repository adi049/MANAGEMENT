-- PHASE 5 · SETTINGS
-- Run once in Supabase SQL Editor after the Phase 5 foundation/recovery SQL.

create or replace function public.update_business_settings(
  p_business_id uuid, p_name text, p_type text, p_phone text default null,
  p_email text default null, p_address text default null, p_retention_days integer default 90
) returns public.businesses language plpgsql security definer set search_path = public as $$
declare v_business public.businesses;
begin
  if auth.uid() is null then raise exception 'User must be authenticated'; end if;
  if nullif(trim(coalesce(p_name, '')), '') is null then raise exception 'Business name is required'; end if;
  if p_retention_days is null or p_retention_days < 1 or p_retention_days > 3650 then raise exception 'Retention period must be between 1 and 3650 days'; end if;
  if not exists (select 1 from public.business_users bu where bu.user_id=auth.uid() and bu.business_id=p_business_id and bu.role='owner') then raise exception 'Only the business owner can change business settings'; end if;
  update public.businesses set name=trim(p_name), business_type=coalesce(nullif(trim(p_type),''),'other'), phone=nullif(trim(coalesce(p_phone,'')),''), email=nullif(trim(coalesce(p_email,'')),''), address=nullif(trim(coalesce(p_address,'')),''), retention_days=p_retention_days where id=p_business_id returning * into v_business;
  if not found then raise exception 'Business not found'; end if;
  return v_business;
end; $$;

grant execute on function public.update_business_settings(uuid,text,text,text,text,text,integer) to authenticated;
