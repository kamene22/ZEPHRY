-- Zephyr Tai — initial schema
-- PostgreSQL / Supabase. Money is whole Kenya Shillings (numeric(12,0)).
-- Security model:
--   * Catalogue is publicly readable; only admins write.
--   * Orders are created ONLY through create_order() (prices/stock/delivery fee computed server-side).
--   * Payments are written ONLY by Edge Functions using the service role (M-Pesa callback / query).
--   * Stock changes ONLY through adjust_stock() / confirm_payment() / update_order_status(), each logged.

create extension if not exists pgcrypto;

-- ───────────────────────── Enums ─────────────────────────
create type product_classification as enum ('oem', 'aftermarket');
create type fitment_status as enum ('confirmed', 'unverified', 'incompatible');
create type relation_kind as enum ('similar', 'alternative', 'accessory', 'bought_together');
create type fulfilment_method as enum ('collection', 'delivery');
create type order_status as enum ('received', 'payment_confirmed', 'processing', 'ready_for_collection', 'dispatched', 'delivered', 'cancelled');
create type payment_status as enum ('pending', 'processing', 'paid', 'failed', 'cancelled', 'refunded');
create type inventory_reason as enum ('order', 'restock', 'adjustment', 'correction', 'import', 'return');
create type admin_role as enum ('owner', 'staff');

-- ───────────────────────── Users ─────────────────────────
-- "Users" are Supabase auth.users. Profiles and admin membership hang off them.
create table customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text check (phone is null or phone ~ '^254(7|1)[0-9]{8}$'),
  created_at timestamptz not null default now()
);

create table admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role admin_role not null default 'staff',
  created_at timestamptz not null default now()
);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_users where user_id = auth.uid());
$$;

create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_users where user_id = auth.uid() and role = 'owner');
$$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into customer_profiles (user_id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''),
          nullif(new.raw_user_meta_data->>'phone', ''));
  return new;
exception when check_violation then
  insert into customer_profiles (user_id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ───────────────────────── Motorcycle catalogue ─────────────────────────
create table motorcycle_manufacturers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sort_order int not null default 0
);

create table motorcycle_models (
  id uuid primary key default gen_random_uuid(),
  manufacturer_id uuid not null references motorcycle_manufacturers(id) on delete restrict,
  name text not null,
  slug text not null,
  popular boolean not null default false,
  unique (manufacturer_id, slug)
);
create index on motorcycle_models (manufacturer_id);

create table motorcycle_variants (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references motorcycle_models(id) on delete restrict,
  engine_cc int not null check (engine_cc between 49 and 2500),
  year_from int not null check (year_from between 1950 and 2100),
  year_to int check (year_to is null or year_to >= year_from),
  label text
);
create index on motorcycle_variants (model_id);

-- ───────────────────────── Product catalogue ─────────────────────────
create table product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  icon text not null default 'box',
  description text,
  sort_order int not null default 0,
  active boolean not null default true
);

create table product_subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references product_categories(id) on delete restrict,
  name text not null,
  slug text not null,
  unique (category_id, slug)
);

create table brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique
);

create table products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  sku text not null,
  name text not null,
  brand_id uuid references brands(id) on delete set null,
  category_id uuid not null references product_categories(id) on delete restrict,
  subcategory_id uuid references product_subcategories(id) on delete set null,
  classification product_classification not null default 'aftermarket',
  oem_number text,
  part_number text,
  description text not null default '',
  price numeric(12,0) not null check (price > 0),
  warranty text,
  featured boolean not null default false,
  archived boolean not null default false,
  fitment_complete boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index products_sku_key on products (lower(sku));
create index on products (category_id) where not archived;
create index on products (brand_id);
create index on products (featured) where featured and not archived;
create index on products (lower(oem_number));
create index on products (lower(part_number));
create index products_search_idx on products using gin (
  to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(sku,'') || ' ' || coalesce(oem_number,'') || ' ' || coalesce(part_number,''))
);

create table product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  url text not null,
  alt text not null default '',
  sort_order int not null default 0
);
create index on product_images (product_id);

create table product_specifications (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  label text not null,
  value text not null,
  sort_order int not null default 0
);
create index on product_specifications (product_id);

-- Many-to-many: a product fits many variants; a variant has many compatible products.
create table product_fitments (
  product_id uuid not null references products(id) on delete cascade,
  variant_id uuid not null references motorcycle_variants(id) on delete restrict,
  status fitment_status not null default 'unverified',
  notes text,
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  primary key (product_id, variant_id)
);
create index on product_fitments (variant_id);

create table product_relations (
  product_id uuid not null references products(id) on delete cascade,
  related_id uuid not null references products(id) on delete cascade,
  kind relation_kind not null,
  primary key (product_id, related_id, kind),
  check (product_id <> related_id)
);

-- ───────────────────────── Inventory ─────────────────────────
create table inventory (
  product_id uuid primary key references products(id) on delete cascade,
  stock int not null default 0 check (stock >= 0),          -- hard guard against overselling
  low_stock_threshold int not null default 3 check (low_stock_threshold >= 0),
  updated_at timestamptz not null default now()
);

create table inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  change int not null check (change <> 0),
  balance_after int not null,
  reason inventory_reason not null,
  note text,
  order_id uuid,
  actor text,
  created_at timestamptz not null default now()
);
create index on inventory_transactions (product_id, created_at desc);

create or replace function create_inventory_row() returns trigger language plpgsql as $$
begin
  insert into inventory (product_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger products_inventory after insert on products for each row execute function create_inventory_row();

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger products_touch before update on products for each row execute function touch_updated_at();

-- ───────────────────────── Store settings ─────────────────────────
create table business_settings (
  id int primary key default 1 check (id = 1),
  settings jsonb not null,
  payment_mode text not null default 'sandbox' check (payment_mode in ('sandbox', 'production')),
  updated_at timestamptz not null default now()
);

create table collection_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  instructions text not null default '',
  hours text not null default '',
  active boolean not null default true
);

create table delivery_locations (
  id uuid primary key default gen_random_uuid(),
  county text not null,
  area text not null,
  fee numeric(12,0) not null check (fee >= 0),
  notes text,
  active boolean not null default true,
  unique (county, area)
);

create table testimonials (
  id uuid primary key default gen_random_uuid(),
  quote text not null,
  author text not null,
  context text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- ───────────────────────── Customers' garage & carts ─────────────────────────
create table customer_motorcycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  variant_id uuid not null references motorcycle_variants(id) on delete cascade,
  year int not null,
  nickname text,
  registration text,
  created_at timestamptz not null default now()
);
create index on customer_motorcycles (user_id);

-- Server-side carts for signed-in customers (guests keep their cart in the browser).
create table shopping_carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create table cart_items (
  cart_id uuid not null references shopping_carts(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  quantity int not null check (quantity > 0),
  variant_id uuid references motorcycle_variants(id) on delete set null,
  primary key (cart_id, product_id)
);

-- ───────────────────────── Orders & payments ─────────────────────────
create table orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  phone text not null check (phone ~ '^254(7|1)[0-9]{8}$'),
  email text,
  fulfilment fulfilment_method not null,
  collection_location_id uuid references collection_locations(id),
  delivery_zone_id uuid references delivery_locations(id),
  delivery_address text,
  delivery_instructions text,
  subtotal numeric(12,0) not null check (subtotal >= 0),
  delivery_fee numeric(12,0) not null default 0 check (delivery_fee >= 0),
  total numeric(12,0) not null check (total = subtotal + delivery_fee),
  status order_status not null default 'received',
  payment_status payment_status not null default 'pending',
  stock_deducted boolean not null default false,
  needs_attention text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  check ((fulfilment = 'collection' and collection_location_id is not null)
      or (fulfilment = 'delivery' and delivery_zone_id is not null and delivery_address is not null))
);
create index on orders (user_id, created_at desc);
create index on orders (phone);
create index on orders (status, created_at desc);
create index on orders (payment_status);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null references products(id),
  name text not null,           -- snapshot at purchase time
  sku text not null,
  unit_price numeric(12,0) not null check (unit_price > 0),
  quantity int not null check (quantity > 0),
  fitment_note text
);
create index on order_items (order_id);
create index on order_items (product_id);

create table order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  status order_status not null,
  note text,
  actor uuid references auth.users(id),
  at timestamptz not null default now()
);
create index on order_events (order_id, at);

create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete restrict,
  amount numeric(12,0) not null check (amount > 0),
  phone text not null,
  status payment_status not null default 'pending',
  merchant_request_id text,
  checkout_request_id text unique,
  mpesa_receipt text unique,
  result_code int,
  result_desc text,
  environment text not null check (environment in ('sandbox', 'production')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on payments (order_id);

-- Raw callback log for audit/reconciliation. Never exposed to clients.
create table mpesa_callbacks (
  id bigint generated always as identity primary key,
  checkout_request_id text,
  payload jsonb not null,
  received_at timestamptz not null default now()
);

-- ───────────────────────── Functions ─────────────────────────
create or replace function new_order_reference() returns text language plpgsql as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  ref text;
begin
  loop
    ref := 'ZT-' || to_char(now() at time zone 'Africa/Nairobi', 'YYMMDD') || '-';
    for i in 1..5 loop ref := ref || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from orders where reference = ref);
  end loop;
  return ref;
end $$;

-- Creates an order from {customer_name, phone, email, fulfilment, collection_location_id, delivery_zone_id,
-- delivery_address, delivery_instructions, items:[{product_id, quantity, fitment_note}]}.
-- Prices, availability and delivery fee are taken from the database, never the client.
create or replace function create_order(payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_phone text;
  v_name text := trim(payload->>'customer_name');
  v_fulfilment fulfilment_method := (payload->>'fulfilment')::fulfilment_method;
  v_fee numeric := 0;
  v_subtotal numeric := 0;
  v_order_id uuid;
  v_ref text;
  it jsonb;
  p record;
  v_qty int;
begin
  v_phone := regexp_replace(coalesce(payload->>'phone', ''), '[^0-9]', '', 'g');
  if v_phone ~ '^0(7|1)[0-9]{8}$' then v_phone := '254' || substr(v_phone, 2);
  elsif v_phone ~ '^(7|1)[0-9]{8}$' then v_phone := '254' || v_phone; end if;
  if v_phone !~ '^254(7|1)[0-9]{8}$' then raise exception 'Please enter a valid Safaricom number, e.g. 0712 345 678.'; end if;
  if length(coalesce(v_name, '')) < 2 then raise exception 'Please enter your name.'; end if;
  if jsonb_array_length(coalesce(payload->'items', '[]'::jsonb)) = 0 then raise exception 'Your cart is empty.'; end if;
  if jsonb_array_length(payload->'items') > 50 then raise exception 'Too many items in one order.'; end if;

  if v_fulfilment = 'delivery' then
    select fee into v_fee from delivery_locations where id = (payload->>'delivery_zone_id')::uuid and active;
    if not found then raise exception 'Please choose a delivery area.'; end if;
    if length(trim(coalesce(payload->>'delivery_address', ''))) = 0 then raise exception 'Please enter a delivery address.'; end if;
  else
    perform 1 from collection_locations where id = (payload->>'collection_location_id')::uuid and active;
    if not found then raise exception 'Please choose a collection point.'; end if;
  end if;

  v_ref := new_order_reference();
  insert into orders (reference, user_id, customer_name, phone, email, fulfilment, collection_location_id, delivery_zone_id,
                      delivery_address, delivery_instructions, subtotal, delivery_fee, total)
  values (v_ref, auth.uid(), v_name, v_phone, nullif(trim(payload->>'email'), ''), v_fulfilment,
          case when v_fulfilment = 'collection' then (payload->>'collection_location_id')::uuid end,
          case when v_fulfilment = 'delivery' then (payload->>'delivery_zone_id')::uuid end,
          case when v_fulfilment = 'delivery' then trim(payload->>'delivery_address') end,
          nullif(trim(payload->>'delivery_instructions'), ''), 0, 0, 0)
  returning id into v_order_id;

  for it in select * from jsonb_array_elements(payload->'items') loop
    v_qty := (it->>'quantity')::int;
    if v_qty is null or v_qty < 1 or v_qty > 999 then raise exception 'Invalid quantity.'; end if;
    select pr.id, pr.name, pr.sku, pr.price, inv.stock into p
      from products pr join inventory inv on inv.product_id = pr.id
      where pr.id = (it->>'product_id')::uuid and not pr.archived;
    if not found then raise exception 'One of the items in your cart is no longer available.'; end if;
    if v_qty > p.stock then
      if p.stock = 0 then raise exception '% is out of stock.', p.name;
      else raise exception 'Only % of % available.', p.stock, p.name; end if;
    end if;
    insert into order_items (order_id, product_id, name, sku, unit_price, quantity, fitment_note)
    values (v_order_id, p.id, p.name, p.sku, p.price, v_qty, left(it->>'fitment_note', 200));
    v_subtotal := v_subtotal + p.price * v_qty;
  end loop;

  update orders set subtotal = v_subtotal, delivery_fee = v_fee, total = v_subtotal + v_fee where id = v_order_id;
  insert into order_events (order_id, status) values (v_order_id, 'received');
  return jsonb_build_object('id', v_order_id, 'reference', v_ref, 'phone', v_phone);
end $$;

-- Public order lookup: requires reference AND the checkout phone number.
create or replace function get_order(p_reference text, p_phone text) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(o) - 'stock_deducted' - 'needs_attention'
    || jsonb_build_object(
      'items', coalesce((select jsonb_agg(jsonb_build_object('product_id', i.product_id, 'name', i.name, 'sku', i.sku,
                 'unit_price', i.unit_price, 'quantity', i.quantity, 'fitment_note', i.fitment_note)) from order_items i where i.order_id = o.id), '[]'),
      'history', coalesce((select jsonb_agg(jsonb_build_object('status', e.status, 'at', e.at, 'note', e.note) order by e.at) from order_events e where e.order_id = o.id), '[]'),
      'payments', coalesce((select jsonb_agg(jsonb_build_object('id', pm.id, 'order_id', pm.order_id, 'amount', pm.amount, 'phone', pm.phone,
                 'status', pm.status, 'checkout_request_id', pm.checkout_request_id, 'mpesa_receipt', pm.mpesa_receipt,
                 'result_desc', pm.result_desc, 'created_at', pm.created_at) order by pm.created_at desc) from payments pm where pm.order_id = o.id), '[]'),
      'stock_deducted', false, 'needs_attention', null)
  from orders o where o.reference = upper(p_reference) and o.phone = p_phone;
$$;

-- Called by the mpesa-callback / mpesa-query Edge Functions (service role only) after M-Pesa confirms payment.
create or replace function confirm_payment(p_checkout_request_id text, p_receipt text, p_amount numeric, p_payload jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  pay payments%rowtype;
  o orders%rowtype;
  it record;
  short text := '';
begin
  select * into pay from payments where checkout_request_id = p_checkout_request_id for update;
  if not found then raise exception 'Unknown CheckoutRequestID %', p_checkout_request_id; end if;
  if pay.status = 'paid' then return; end if;                -- idempotent
  select * into o from orders where id = pay.order_id for update;
  if p_amount < o.total then
    update payments set status = 'failed', result_desc = format('Amount mismatch: received %s, expected %s', p_amount, o.total), updated_at = now() where id = pay.id;
    update orders set needs_attention = format('M-Pesa amount mismatch (receipt %s). Check manually.', p_receipt) where id = o.id;
    return;
  end if;

  update payments set status = 'paid', mpesa_receipt = p_receipt, result_code = 0, result_desc = 'Paid', updated_at = now() where id = pay.id;

  -- Lock inventory rows in a stable order to avoid deadlocks, then check availability.
  for it in select oi.product_id, sum(oi.quantity) qty, min(oi.sku) sku, inv.stock
            from order_items oi join inventory inv on inv.product_id = oi.product_id
            where oi.order_id = o.id group by oi.product_id, inv.stock order by oi.product_id loop
    perform 1 from inventory where product_id = it.product_id for update;
    if (select stock from inventory where product_id = it.product_id) < it.qty then short := short || it.sku || ' '; end if;
  end loop;

  if short = '' then
    for it in select product_id, sum(quantity) qty from order_items where order_id = o.id group by product_id loop
      update inventory set stock = stock - it.qty, updated_at = now() where product_id = it.product_id;
      insert into inventory_transactions (product_id, change, balance_after, reason, note, order_id, actor)
      values (it.product_id, -it.qty, (select stock from inventory where product_id = it.product_id), 'order', 'Order ' || o.reference, o.id, 'mpesa');
    end loop;
    update orders set payment_status = 'paid', status = case when status = 'received' then 'payment_confirmed' else status end,
                      stock_deducted = true where id = o.id;
  else
    update orders set payment_status = 'paid', status = 'payment_confirmed',
                      needs_attention = 'Paid, but insufficient stock for: ' || trim(short) || '. Contact customer.' where id = o.id;
  end if;
  insert into order_events (order_id, status, note) values (o.id, 'payment_confirmed', 'M-Pesa receipt ' || p_receipt);
end $$;

create or replace function fail_payment(p_checkout_request_id text, p_result_code int, p_desc text)
returns void language plpgsql security definer set search_path = public as $$
declare pay payments%rowtype;
begin
  select * into pay from payments where checkout_request_id = p_checkout_request_id for update;
  if not found or pay.status = 'paid' then return; end if;
  update payments set status = case when p_result_code = 1032 then 'cancelled'::payment_status else 'failed'::payment_status end,
                      result_code = p_result_code, result_desc = p_desc, updated_at = now() where id = pay.id;
  update orders set payment_status = case when p_result_code = 1032 then 'cancelled'::payment_status else 'failed'::payment_status end
    where id = pay.order_id and payment_status <> 'paid';
end $$;

create or replace function adjust_stock(p_product_id uuid, p_change int, p_reason inventory_reason, p_note text)
returns int language plpgsql security definer set search_path = public as $$
declare v_balance int;
begin
  if not is_admin() then raise exception 'Administrator access required.'; end if;
  if p_change = 0 then raise exception 'Enter a whole-number change.'; end if;
  update inventory set stock = stock + p_change, updated_at = now() where product_id = p_product_id returning stock into v_balance;
  if not found then raise exception 'Product not found.'; end if;
  insert into inventory_transactions (product_id, change, balance_after, reason, note, actor)
  values (p_product_id, p_change, v_balance, p_reason, p_note, (select email from auth.users where id = auth.uid()));
  return v_balance;
exception when check_violation then
  raise exception 'Stock cannot go below zero.';
end $$;

create or replace function update_order_status(p_order_id uuid, p_status order_status, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare o orders%rowtype; it record; v_balance int;
begin
  if not is_admin() then raise exception 'Administrator access required.'; end if;
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if p_status not in ('cancelled', 'received') and o.payment_status <> 'paid' then
    raise exception 'Payment has not been confirmed for this order.';
  end if;
  if p_status = 'cancelled' and o.stock_deducted then
    for it in select product_id, sum(quantity) qty from order_items where order_id = o.id group by product_id loop
      update inventory set stock = stock + it.qty, updated_at = now() where product_id = it.product_id returning stock into v_balance;
      insert into inventory_transactions (product_id, change, balance_after, reason, note, order_id, actor)
      values (it.product_id, it.qty, v_balance, 'return', 'Cancelled order ' || o.reference, o.id, (select email from auth.users where id = auth.uid()));
    end loop;
    update orders set stock_deducted = false where id = o.id;
  end if;
  update orders set status = p_status where id = o.id;
  insert into order_events (order_id, status, note, actor) values (o.id, p_status, p_note, auth.uid());
end $$;

create or replace function mark_refunded(p_order_id uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Administrator access required.'; end if;
  update orders set payment_status = 'refunded' where id = p_order_id and payment_status = 'paid';
  if not found then raise exception 'Only paid orders can be marked refunded.'; end if;
  update payments set status = 'refunded', updated_at = now() where order_id = p_order_id and status = 'paid';
  insert into order_events (order_id, status, note, actor)
  select id, status, 'Refund recorded: ' || p_note, auth.uid() from orders where id = p_order_id;
end $$;

create or replace function replace_fitments(p_product_id uuid, p_fitments jsonb, p_complete boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Administrator access required.'; end if;
  delete from product_fitments where product_id = p_product_id;
  insert into product_fitments (product_id, variant_id, status, notes, verified_by, verified_at)
  select p_product_id, (f->>'variant_id')::uuid, (f->>'status')::fitment_status, nullif(f->>'notes', ''),
         case when f->>'status' = 'confirmed' then auth.uid() end, case when f->>'status' = 'confirmed' then now() end
  from jsonb_array_elements(p_fitments) f;
  update products set fitment_complete = p_complete where id = p_product_id;
end $$;

-- Bulk CSV import (rows pre-parsed by the admin UI). Upserts by SKU in one transaction and reports problems.
create or replace function import_products(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb; f jsonb; n int := 1;
  created int := 0; updated int := 0;
  skipped jsonb := '[]'; warnings jsonb := '[]';
  v_cat uuid; v_sub uuid; v_brand uuid; v_pid uuid; v_variant uuid; v_price numeric; v_stock int; v_cur int; v_existing boolean;
  v_actor text;
begin
  if not is_admin() then raise exception 'Administrator access required.'; end if;
  v_actor := (select email from auth.users where id = auth.uid());
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1;
    if coalesce(trim(r->>'sku'), '') = '' then skipped := skipped || jsonb_build_object('row', n, 'reason', 'Missing SKU'); continue; end if;
    if coalesce(trim(r->>'name'), '') = '' then skipped := skipped || jsonb_build_object('row', n, 'reason', 'Missing product name'); continue; end if;
    v_price := nullif(regexp_replace(coalesce(r->>'price', ''), '[^0-9.]', '', 'g'), '')::numeric;
    if v_price is null or v_price <= 0 then skipped := skipped || jsonb_build_object('row', n, 'reason', 'Missing or invalid price for ' || (r->>'sku')); continue; end if;
    if coalesce(trim(r->>'category'), '') = '' then skipped := skipped || jsonb_build_object('row', n, 'reason', 'Missing category for ' || (r->>'sku')); continue; end if;

    select id into v_cat from product_categories where lower(name) = lower(trim(r->>'category'));
    if v_cat is null then
      insert into product_categories (name, slug) values (trim(r->>'category'), regexp_replace(lower(trim(r->>'category')), '[^a-z0-9]+', '-', 'g')) returning id into v_cat;
      warnings := warnings || jsonb_build_object('row', n, 'message', 'Created new category "' || (r->>'category') || '"');
    end if;
    v_sub := null;
    if coalesce(trim(r->>'subcategory'), '') <> '' then
      select id into v_sub from product_subcategories where category_id = v_cat and lower(name) = lower(trim(r->>'subcategory'));
      if v_sub is null then
        insert into product_subcategories (category_id, name, slug) values (v_cat, trim(r->>'subcategory'), regexp_replace(lower(trim(r->>'subcategory')), '[^a-z0-9]+', '-', 'g')) returning id into v_sub;
      end if;
    end if;
    v_brand := null;
    if coalesce(trim(r->>'brand'), '') <> '' then
      select id into v_brand from brands where lower(name) = lower(trim(r->>'brand'));
      if v_brand is null then
        insert into brands (name, slug) values (trim(r->>'brand'), regexp_replace(lower(trim(r->>'brand')), '[^a-z0-9]+', '-', 'g')) returning id into v_brand;
      end if;
    end if;

    select id into v_pid from products where lower(sku) = lower(trim(r->>'sku'));
    v_existing := v_pid is not null;
    if v_existing then
      update products set name = trim(r->>'name'), category_id = v_cat, subcategory_id = v_sub, brand_id = v_brand,
        classification = case when lower(r->>'classification') like 'oem%' then 'oem'::product_classification else 'aftermarket' end,
        price = round(v_price), oem_number = nullif(r->>'oem_number', ''), part_number = nullif(r->>'part_number', ''),
        description = coalesce(r->>'description', ''), warranty = nullif(r->>'warranty', ''),
        featured = coalesce(r->>'featured', '') ~* '^(yes|true|1)$'
      where id = v_pid;
      updated := updated + 1;
    else
      insert into products (sku, slug, name, category_id, subcategory_id, brand_id, classification, price, oem_number, part_number, description, warranty, featured)
      values (trim(r->>'sku'), regexp_replace(lower(trim(r->>'name') || '-' || trim(r->>'sku')), '[^a-z0-9]+', '-', 'g'), trim(r->>'name'), v_cat, v_sub, v_brand,
        case when lower(r->>'classification') like 'oem%' then 'oem'::product_classification else 'aftermarket' end,
        round(v_price), nullif(r->>'oem_number', ''), nullif(r->>'part_number', ''), coalesce(r->>'description', ''), nullif(r->>'warranty', ''),
        coalesce(r->>'featured', '') ~* '^(yes|true|1)$')
      returning id into v_pid;
      created := created + 1;
    end if;

    if jsonb_array_length(coalesce(r->'specs', '[]')) > 0 then
      delete from product_specifications where product_id = v_pid;
      insert into product_specifications (product_id, label, value, sort_order)
      select v_pid, s->>'label', s->>'value', ord from jsonb_array_elements(r->'specs') with ordinality as t(s, ord);
    end if;

    if jsonb_array_length(coalesce(r->'fits', '[]')) = 0 then
      warnings := warnings || jsonb_build_object('row', n, 'message', (r->>'sku') || ': no compatibility information');
    end if;
    for f in select * from jsonb_array_elements(coalesce(r->'fits', '[]')) loop
      select v.id into v_variant from motorcycle_variants v join motorcycle_models m on m.id = v.model_id
        join motorcycle_manufacturers mf on mf.id = m.manufacturer_id
        where lower(mf.name) = lower(f->>'make') and lower(m.name) = lower(f->>'model')
          and (f->>'cc' is null or v.engine_cc = (f->>'cc')::int) limit 1;
      if v_variant is null then
        warnings := warnings || jsonb_build_object('row', n, 'message', (r->>'sku') || ': motorcycle "' || (f->>'make') || ' ' || (f->>'model') || '" not in catalogue — fitment skipped');
      else
        insert into product_fitments (product_id, variant_id, status, notes) values (v_pid, v_variant, 'unverified', 'Imported — verify')
        on conflict (product_id, variant_id) do nothing;
      end if;
    end loop;
    if not exists (select 1 from product_images where product_id = v_pid) then
      warnings := warnings || jsonb_build_object('row', n, 'message', (r->>'sku') || ': no images');
    end if;

    if coalesce(r->>'stock', '') <> '' then
      v_stock := greatest(0, floor((r->>'stock')::numeric)::int);
      select stock into v_cur from inventory where product_id = v_pid;
      if v_stock <> v_cur then
        update inventory set stock = v_stock, updated_at = now() where product_id = v_pid;
        insert into inventory_transactions (product_id, change, balance_after, reason, note, actor)
        values (v_pid, v_stock - v_cur, v_stock, 'import', 'CSV import', v_actor);
      end if;
    end if;
    if coalesce(r->>'low_stock_threshold', '') ~ '^[0-9]+$' then
      update inventory set low_stock_threshold = (r->>'low_stock_threshold')::int where product_id = v_pid;
    end if;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated, 'skipped', skipped, 'warnings', warnings);
end $$;

-- Lock down function execution.
revoke execute on function confirm_payment(text, text, numeric, jsonb) from public, anon, authenticated;
revoke execute on function fail_payment(text, int, text) from public, anon, authenticated;
grant execute on function create_order(jsonb) to anon, authenticated;
grant execute on function get_order(text, text) to anon, authenticated;

-- ───────────────────────── Row-level security ─────────────────────────
alter table customer_profiles enable row level security;
alter table admin_users enable row level security;
alter table motorcycle_manufacturers enable row level security;
alter table motorcycle_models enable row level security;
alter table motorcycle_variants enable row level security;
alter table product_categories enable row level security;
alter table product_subcategories enable row level security;
alter table brands enable row level security;
alter table products enable row level security;
alter table product_images enable row level security;
alter table product_specifications enable row level security;
alter table product_fitments enable row level security;
alter table product_relations enable row level security;
alter table inventory enable row level security;
alter table inventory_transactions enable row level security;
alter table business_settings enable row level security;
alter table collection_locations enable row level security;
alter table delivery_locations enable row level security;
alter table testimonials enable row level security;
alter table customer_motorcycles enable row level security;
alter table shopping_carts enable row level security;
alter table cart_items enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table order_events enable row level security;
alter table payments enable row level security;
alter table mpesa_callbacks enable row level security;

-- Profiles
create policy "own profile read" on customer_profiles for select using (user_id = auth.uid() or is_admin());
create policy "own profile update" on customer_profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Admin membership: admins can see the list; only owners can grant/revoke.
create policy "admins read admins" on admin_users for select using (user_id = auth.uid() or is_admin());
create policy "owners manage admins" on admin_users for all using (is_owner()) with check (is_owner());

-- Public catalogue reads, admin writes
do $$
declare t text;
begin
  foreach t in array array['motorcycle_manufacturers','motorcycle_models','motorcycle_variants','product_categories',
                           'product_subcategories','brands','product_images','product_specifications','product_fitments',
                           'product_relations','inventory','collection_locations','delivery_locations']
  loop
    execute format('create policy "public read" on %I for select using (true)', t);
    execute format('create policy "admin write" on %I for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

create policy "public read active products" on products for select using (not archived or is_admin());
create policy "admin write products" on products for all using (is_admin()) with check (is_admin());

create policy "public read settings" on business_settings for select using (true);
create policy "admin update settings" on business_settings for update using (is_admin()) with check (is_admin());

create policy "public read published testimonials" on testimonials for select using (published or is_admin());
create policy "admin write testimonials" on testimonials for all using (is_admin()) with check (is_admin());

create policy "admin read inventory history" on inventory_transactions for select using (is_admin());

-- Garage & carts: owner only
create policy "own garage" on customer_motorcycles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own cart" on shopping_carts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own cart items" on cart_items for all
  using (exists (select 1 from shopping_carts c where c.id = cart_id and c.user_id = auth.uid()))
  with check (exists (select 1 from shopping_carts c where c.id = cart_id and c.user_id = auth.uid()));

-- Orders: customers read their own; admins read all. No direct inserts/updates (functions only).
create policy "read own orders" on orders for select using (user_id = auth.uid() or is_admin());
create policy "read own order items" on order_items for select
  using (exists (select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or is_admin())));
create policy "read own order events" on order_events for select
  using (exists (select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or is_admin())));
create policy "read own payments" on payments for select
  using (exists (select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or is_admin())));
-- mpesa_callbacks: no policies → only the service role can access.

-- ───────────────────────── Storage ─────────────────────────
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true) on conflict do nothing;
create policy "public read product images" on storage.objects for select using (bucket_id = 'product-images');
create policy "admin upload product images" on storage.objects for insert with check (bucket_id = 'product-images' and is_admin());
create policy "admin modify product images" on storage.objects for update using (bucket_id = 'product-images' and is_admin());
create policy "admin delete product images" on storage.objects for delete using (bucket_id = 'product-images' and is_admin());

-- ───────────────────────── Initial settings (placeholders) ─────────────────────────
insert into business_settings (id, settings, payment_mode) values (1, jsonb_build_object(
  'business_name', 'Zephyr Tai',
  'tagline', 'Vision Drives Prosperity.',
  'address', 'Rehema College House, Ground Floor, junction of University Way and Koinange Street, Nairobi',
  'phone', '0700 000 000',
  'whatsapp', '254700000000',
  'email', 'info@example.co.ke',
  'opening_hours', 'Opening hours to be confirmed',
  'about', 'Zephyr Tai supplies motorcycle spare parts to riders and mechanics in Kenya. We focus on helping you find the right component for your motorcycle — by make, model, engine capacity and year — and on giving clear product information so you can buy with confidence.',
  'returns_policy', 'Our returns and refund policy is being finalised. Please contact us before returning any item and we will help you.',
  'delivery_info', 'Delivery fees are shown at checkout based on your area. Delivery times are confirmed by our team after your order is placed.',
  'placeholders', jsonb_build_array('phone', 'whatsapp', 'email', 'opening_hours', 'returns_policy')
), 'sandbox');

insert into collection_locations (name, address, instructions, hours) values (
  'Zephyr Tai — Rehema College House',
  'Ground Floor, Rehema College House, junction of University Way and Koinange Street, Nairobi CBD',
  'Bring your order reference and the phone number used at checkout. We will notify you when your order is ready.',
  'Opening hours to be confirmed');
