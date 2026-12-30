-- ============================================================================
-- CUCI KARPET BANGKA — Supabase Cloud Schema (Gratis untuk Multi-Perangkat)
-- Jalankan SQL ini 1x di Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

create table if not exists ckb_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists ckb_customers (
  id text primary key,
  name text not null,
  phone text not null,
  address text default '',
  landmark text default '',
  area text default 'pangkalpinang',
  shareloc_url text default '',
  shareloc_history jsonb not null default '[]'::jsonb,
  notes text default '',
  gmaps_reviewed boolean not null default false,
  gmaps_discount_claimed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ckb_orders (
  id text primary key,
  order_number text unique not null,
  customer_id text not null references ckb_customers(id) on delete cascade,
  customer_name text not null,
  customer_phone text not null,
  customer_address text default '',
  customer_landmark text default '',
  shareloc_url text default '',
  area text default 'pangkalpinang',
  order_type text not null,
  status text not null,
  estimated_carpet_count integer not null default 1,
  pickup_date text default '',
  pickup_time text default '',
  delivery_date text default '',
  delivery_time text default '',
  received_at text default '',
  due_date text default '',
  completed_at text default '',
  items jsonb not null default '[]'::jsonb,
  photos jsonb not null default '[]'::jsonb,
  is_measured boolean not null default false,
  subtotal numeric not null default 0,
  discount_gmaps boolean not null default false,
  discount_gmaps_amount numeric not null default 0,
  discount_manual numeric not null default 0,
  delivery_fee numeric not null default 0,
  total numeric not null default 0,
  payment_status text not null default 'unpaid',
  payment_method text default '',
  paid_amount numeric not null default 0,
  paid_at text default '',
  notes text default '',
  warranty_count integer not null default 0,
  warranty_notes text default '',
  pickup_notified_at text default '',
  ready_notified_at text default '',
  status_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Aktifkan akses API untuk aplikasi internal (dilindungi PIN di aplikasi)
alter table ckb_settings enable row level security;
alter table ckb_customers enable row level security;
alter table ckb_orders enable row level security;

drop policy if exists "ckb_settings_all" on ckb_settings;
create policy "ckb_settings_all" on ckb_settings for all using (true) with check (true);

drop policy if exists "ckb_customers_all" on ckb_customers;
create policy "ckb_customers_all" on ckb_customers for all using (true) with check (true);

drop policy if exists "ckb_orders_all" on ckb_orders;
create policy "ckb_orders_all" on ckb_orders for all using (true) with check (true);
