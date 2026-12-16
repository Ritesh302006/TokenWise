-- TokenWise Supabase PostgreSQL Schema & Row Level Security
-- Apply this schema in your Supabase SQL Editor before connecting SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.

create extension if not exists "pgcrypto";

-- 1. Public-shareable anonymized optimization reports
create table if not exists public.reports (
  id text primary key,
  created_at timestamptz not null default now(),
  total_current_monthly_usd numeric(12, 2) not null,
  total_optimized_monthly_usd numeric(12, 2) not null,
  total_monthly_savings_usd numeric(12, 2) not null,
  total_annual_savings_usd numeric(12, 2) not null,
  total_percentage_reduction numeric(6, 2) not null,
  business_recommendation text not null,
  analysis_json jsonb not null
);

-- 2. Individual workloads belonging to a report
create table if not exists public.workloads (
  id uuid primary key default gen_random_uuid(),
  report_id text not null references public.reports(id) on delete cascade,
  workload_name text not null,
  provider text not null,
  model_id text not null,
  recommended_model_id text not null,
  monthly_requests bigint not null,
  avg_input_tokens integer not null,
  avg_output_tokens integer not null,
  task_type text not null,
  quality_requirement text not null,
  repeated_prefix_pct numeric(5, 2) not null default 0,
  batch_eligible_pct numeric(5, 2) not null default 0,
  current_monthly_cost_usd numeric(12, 2) not null,
  optimized_monthly_cost_usd numeric(12, 2) not null,
  created_at timestamptz not null default now()
);

-- 3. Private lead capture (strictly separated from public reports; never exposed via anon RLS)
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  report_id text references public.reports(id) on delete set null,
  email text not null,
  company_name text,
  job_role text,
  monthly_spend_band text,
  created_at timestamptz not null default now()
);

-- 4. Price-drop alert subscriptions for already-efficient configurations
create table if not exists public.price_alert_subscriptions (
  id uuid primary key default gen_random_uuid(),
  report_id text references public.reports(id) on delete set null,
  email text not null,
  watched_models text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_workloads_report_id on public.workloads(report_id);
create index if not exists idx_leads_created_at on public.leads(created_at desc);
create index if not exists idx_price_alerts_email on public.price_alert_subscriptions(email);

-- Enable Row Level Security (RLS) on all tables
alter table public.reports enable row level security;
alter table public.workloads enable row level security;
alter table public.leads enable row level security;
alter table public.price_alert_subscriptions enable row level security;

-- Public read-only access ONLY to anonymized reports & workloads (zero PII stored in these tables)
create policy "Public can view anonymized reports"
  on public.reports for select
  using (true);

create policy "Public can view anonymized workloads"
  on public.workloads for select
  using (true);

-- Block all anonymous/public reads & writes on PII tables (service_role bypasses RLS server-side)
create policy "No public access to leads"
  on public.leads for all
  using (false)
  with check (false);

create policy "No public access to price alerts"
  on public.price_alert_subscriptions for all
  using (false)
  with check (false);
