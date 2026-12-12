-- Apply manually on the phác đồ Supabase project. Learner links remain unchanged.
begin;

alter table public.customers add column if not exists qld_hold jsonb;

-- The existing T4 viewer and token function enforce end_date. While a hold is
-- open, an expired end_date also blocks clients that predate the hold UI.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.customers'::regclass and conname = 'qld_held_learner_expiry'
  ) then
    alter table public.customers add constraint qld_held_learner_expiry
      check (qld_hold is null or end_date is not distinct from date '1970-01-01');
  end if;
end;
$$;

create or replace function public.qld_set_learner_hold(
  p_customer_id text, p_expected_updated_at timestamptz, p_action text
) returns table(end_date date, duration_days integer, qld_hold jsonb, updated_at timestamptz)
language plpgsql
set search_path = ''
as $$
declare
  learner public.customers%rowtype;
  today date := (statement_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date;
  next_end date;
  original_end date;
begin
  select c.* into learner from public.customers c
   where c.customer_id = p_customer_id and c.updated_at = p_expected_updated_at
   for update;
  if not found or coalesce(upper(learner.status::text),'') not in ('ACTIVE','1') or learner.start_date is null then
    return;
  end if;

  if p_action = 'hold' and learner.qld_hold is null and learner.end_date >= today and learner.start_date <= today then
    return query update public.customers c
      set qld_hold = jsonb_build_object('heldOn',today,'previousEndDate',learner.end_date),
          end_date = date '1970-01-01', updated_at = greatest(now(),c.updated_at + interval '1 microsecond')
      where c.customer_id = p_customer_id
      returning c.end_date,c.duration_days,c.qld_hold,c.updated_at;
  elsif p_action = 'resume' and learner.qld_hold is not null and learner.end_date = date '1970-01-01' then
    original_end := (learner.qld_hold->>'previousEndDate')::date;
    next_end := original_end + greatest(0,today - (learner.qld_hold->>'heldOn')::date);
    if next_end is null or next_end < learner.start_date then
      return;
    end if;
    -- Preserve start_date and existing lesson/day history consumed by the T4 viewer.
    return query update public.customers c
      set qld_hold = null, end_date = next_end, duration_days = next_end - learner.start_date,
          updated_at = greatest(now(),c.updated_at + interval '1 microsecond')
      where c.customer_id = p_customer_id
      returning c.end_date,c.duration_days,c.qld_hold,c.updated_at;
  end if;
end;
$$;

revoke execute on function public.qld_set_learner_hold(text,timestamptz,text) from public, anon, authenticated;
grant execute on function public.qld_set_learner_hold(text,timestamptz,text) to service_role;
commit;
