-- Apply manually to the phác đồ Supabase project after checking the existing schema.
-- Existing days are preserved. Writes are made by the server with service_role.
begin;

create table if not exists public.attendance_logs (
    id uuid primary key default gen_random_uuid(),
    customer_id text not null references public.customers(customer_id) on delete cascade,
    access_date date not null,
    created_at timestamptz not null default now(),
    unique (customer_id, access_date)
);

alter table public.attendance_logs enable row level security;
create index if not exists idx_attendance_logs_date on public.attendance_logs (access_date);

commit;
