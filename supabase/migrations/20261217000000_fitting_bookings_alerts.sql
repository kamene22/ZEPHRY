-- Parts + fitting, repair bookings and fleet enquiries, back-in-stock requests, best sellers.
--   * products.fitting_price: labour to fit one at our workshop. Null = not offered online. Staff set it (admin or CSV).
--   * order_items.fitting_fee / orders.fitting_total: fitting is part of the subtotal, so total = subtotal + delivery_fee still holds
--     and the M-Pesa amount (orders.total) needs no change. Fitting is only allowed on collection orders.
--   * service_bookings: repair bookings and fleet enquiries. Customers request; staff confirm a time (update_booking).
--     Nothing is sent automatically: staff message the customer (the admin page prepares a WhatsApp message).
--   * stock_alerts: "tell me when it's back". Staff see who is waiting when a part is restocked and message them.
--   * best_sellers(): most sold products on the website (paid orders, last 90 days).

alter table products add column fitting_price numeric(12,0) check (fitting_price is null or fitting_price > 0);
alter table order_items add column fitting_fee numeric(12,0) not null default 0 check (fitting_fee >= 0);
alter table orders add column fitting_total numeric(12,0) not null default 0 check (fitting_total >= 0);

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
  v_fit boolean;
  v_fee_line numeric;
  v_fit_total numeric := 0;
  v_method payment_method := coalesce(nullif(payload->>'payment_method', ''), 'mpesa')::payment_method;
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

  if v_method = 'pay_on_collection' and v_fulfilment <> 'collection' then
    raise exception 'Paying when you collect is only available for collection orders.';
  end if;

  v_ref := new_order_reference();
  insert into orders (reference, user_id, customer_name, phone, email, fulfilment, collection_location_id, delivery_zone_id,
                      delivery_address, delivery_instructions, subtotal, delivery_fee, total, payment_method)
  values (v_ref, auth.uid(), v_name, v_phone, nullif(trim(payload->>'email'), ''), v_fulfilment,
          case when v_fulfilment = 'collection' then (payload->>'collection_location_id')::uuid end,
          case when v_fulfilment = 'delivery' then (payload->>'delivery_zone_id')::uuid end,
          case when v_fulfilment = 'delivery' then trim(payload->>'delivery_address') end,
          nullif(trim(payload->>'delivery_instructions'), ''), 0, 0, 0, v_method)
  returning id into v_order_id;

  for it in select * from jsonb_array_elements(payload->'items') loop
    v_qty := (it->>'quantity')::int;
    if v_qty is null or v_qty < 1 or v_qty > 999 then raise exception 'Invalid quantity.'; end if;
    v_fit := coalesce((it->>'fitting')::boolean, false);
    select pr.id, pr.name, pr.sku, pr.price, pr.fitting_price, inv.stock into p
      from products pr join inventory inv on inv.product_id = pr.id
      where pr.id = (it->>'product_id')::uuid and not pr.archived;
    if not found then raise exception 'One of the items in your cart is no longer available.'; end if;
    if v_qty > p.stock then
      if p.stock = 0 then raise exception '% is out of stock.', p.name;
      else raise exception 'Only % of % available.', p.stock, p.name; end if;
    end if;
    -- Fitting at our workshop: priced from the products table, never from the browser.
    if v_fit and p.fitting_price is null then raise exception 'Fitting is not offered online for %.', p.name; end if;
    if v_fit and v_fulfilment <> 'collection' then raise exception 'Fitting is done at our workshop. Please choose collection.'; end if;
    v_fee_line := case when v_fit then p.fitting_price * v_qty else 0 end;
    insert into order_items (order_id, product_id, name, sku, unit_price, quantity, fitment_note, fitting_fee)
    values (v_order_id, p.id, p.name, p.sku, p.price, v_qty, left(it->>'fitment_note', 200), v_fee_line);
    v_subtotal := v_subtotal + p.price * v_qty + v_fee_line;
    v_fit_total := v_fit_total + v_fee_line;
  end loop;

  update orders set subtotal = v_subtotal, fitting_total = v_fit_total, delivery_fee = v_fee, total = v_subtotal + v_fee where id = v_order_id;

  -- Pay on collection: set the parts aside now (stock was checked above, rows are locked here), so they are
  -- still there when the customer comes in. Cancelling the order puts them back (update_order_status).
  if v_method = 'pay_on_collection' then
    for it in select jsonb_build_object('product_id', product_id, 'qty', sum(quantity)) from order_items where order_id = v_order_id group by product_id loop
      perform 1 from inventory where product_id = (it->>'product_id')::uuid for update;
      if (select stock from inventory where product_id = (it->>'product_id')::uuid) < (it->>'qty')::int then
        raise exception 'Some items just sold out. Please check your cart.';
      end if;
      update inventory set stock = stock - (it->>'qty')::int, updated_at = now() where product_id = (it->>'product_id')::uuid;
      insert into inventory_transactions (product_id, change, balance_after, reason, note, order_id, actor)
      values ((it->>'product_id')::uuid, -(it->>'qty')::int, (select stock from inventory where product_id = (it->>'product_id')::uuid),
              'order', 'Order ' || v_ref || ' (held for collection)', v_order_id, 'checkout');
    end loop;
    update orders set stock_deducted = true where id = v_order_id;
  end if;

  insert into order_events (order_id, status, note) values (v_order_id, 'received',
    case when v_method = 'pay_on_collection' then 'Pay when collecting. Parts set aside.' end);
  return jsonb_build_object('id', v_order_id, 'reference', v_ref, 'phone', v_phone);
end $$;

create or replace function get_order(p_reference text, p_phone text) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(o) - 'stock_deducted' - 'needs_attention'
    || jsonb_build_object(
      'items', coalesce((select jsonb_agg(jsonb_build_object('product_id', i.product_id, 'name', i.name, 'sku', i.sku,
                 'unit_price', i.unit_price, 'quantity', i.quantity, 'fitment_note', i.fitment_note, 'fitting_fee', i.fitting_fee)) from order_items i where i.order_id = o.id), '[]'),
      'history', coalesce((select jsonb_agg(jsonb_build_object('status', e.status, 'at', e.at, 'note', e.note) order by e.at) from order_events e where e.order_id = o.id), '[]'),
      'payments', coalesce((select jsonb_agg(jsonb_build_object('id', pm.id, 'order_id', pm.order_id, 'amount', pm.amount, 'phone', pm.phone,
                 'status', pm.status, 'checkout_request_id', pm.checkout_request_id, 'mpesa_receipt', pm.mpesa_receipt,
                 'result_desc', pm.result_desc, 'created_at', pm.created_at) order by pm.created_at desc) from payments pm where pm.order_id = o.id), '[]'),
      'stock_deducted', false, 'needs_attention', null)
  from orders o where o.reference = upper(p_reference) and o.phone = p_phone;
$$;

-- Fitting prices from a price list (CSV column fitting_price). Blank rows are not sent; "none" removes the price.
create or replace function set_fitting_prices(p_rows jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare r jsonb; v text;
begin
  if not is_admin() then raise exception 'Administrator access required.'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v := lower(trim(coalesce(r->>'fitting_price', '')));
    if v in ('none', 'no', '-') then
      update products set fitting_price = null where lower(sku) = lower(trim(r->>'sku'));
    elsif nullif(regexp_replace(v, '[^0-9.]', '', 'g'), '')::numeric > 0 then
      update products set fitting_price = round(regexp_replace(v, '[^0-9.]', '', 'g')::numeric) where lower(sku) = lower(trim(r->>'sku'));
    end if;
  end loop;
end $$;

-- ───────── Repair bookings and fleet enquiries ─────────
create type booking_kind as enum ('repair', 'fleet');
create type booking_status as enum ('requested', 'confirmed', 'completed', 'cancelled');

create table service_bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  kind booking_kind not null default 'repair',
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null check (length(customer_name) between 2 and 120),
  phone text not null check (phone ~ '^254(7|1)[0-9]{8}$'),
  company text check (length(company) <= 120),
  fleet_size int check (fleet_size is null or fleet_size between 1 and 100000),
  bike text not null default '' check (length(bike) <= 160),
  service text not null default '' check (length(service) <= 120),
  problem text not null default '' check (length(problem) <= 1000),
  preferred_date date,
  preferred_slot text not null default 'any' check (preferred_slot in ('morning', 'afternoon', 'any')),
  status booking_status not null default 'requested',
  confirmed_for timestamptz,
  staff_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on service_bookings (status, created_at desc);
create index on service_bookings (phone);
alter table service_bookings enable row level security;
create policy "admin read bookings" on service_bookings for select using (is_admin());

create or replace function new_booking_reference() returns text language plpgsql as $$
declare alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; ref text;
begin
  loop
    ref := 'BK-' || to_char(now() at time zone 'Africa/Nairobi', 'YYMMDD') || '-';
    for i in 1..5 loop ref := ref || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from service_bookings where reference = ref);
  end loop;
  return ref;
end $$;

create or replace function create_booking(payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_phone text := regexp_replace(coalesce(payload->>'phone', ''), '[^0-9]', '', 'g');
  v_name text := trim(coalesce(payload->>'customer_name', ''));
  v_kind booking_kind := coalesce(nullif(payload->>'kind', ''), 'repair')::booking_kind;
  v_date date := nullif(payload->>'preferred_date', '')::date;
  v_size int := nullif(payload->>'fleet_size', '')::int;
  v_ref text;
begin
  if v_phone ~ '^0(7|1)[0-9]{8}$' then v_phone := '254' || substr(v_phone, 2);
  elsif v_phone ~ '^(7|1)[0-9]{8}$' then v_phone := '254' || v_phone; end if;
  if v_phone !~ '^254(7|1)[0-9]{8}$' then raise exception 'Please enter a valid Safaricom number, e.g. 0712 345 678.'; end if;
  if length(v_name) < 2 then raise exception 'Please enter your name.'; end if;
  if v_kind = 'repair' and length(trim(coalesce(payload->>'bike', ''))) = 0 then raise exception 'Please tell us your motorcycle make and model.'; end if;
  if v_kind = 'fleet' and coalesce(v_size, 0) < 1 then raise exception 'Please tell us how many motorcycles are in your fleet.'; end if;
  if v_date is not null and v_date < (now() at time zone 'Africa/Nairobi')::date then raise exception 'Please choose a date from today onwards.'; end if;
  -- Simple guard against floods from one number.
  if (select count(*) from service_bookings where phone = v_phone and created_at > now() - interval '1 day') >= 5 then
    raise exception 'We already have several requests from this number today. Please call or WhatsApp us.';
  end if;
  v_ref := new_booking_reference();
  insert into service_bookings (reference, kind, user_id, customer_name, phone, company, fleet_size, bike, service, problem, preferred_date, preferred_slot)
  values (v_ref, v_kind, auth.uid(), left(v_name, 120), v_phone, nullif(left(trim(coalesce(payload->>'company', '')), 120), ''),
          case when v_kind = 'fleet' then v_size end, left(trim(coalesce(payload->>'bike', '')), 160), left(trim(coalesce(payload->>'service', '')), 120),
          left(trim(coalesce(payload->>'problem', '')), 1000), v_date,
          case when payload->>'preferred_slot' in ('morning', 'afternoon') then payload->>'preferred_slot' else 'any' end);
  return jsonb_build_object('reference', v_ref, 'phone', v_phone);
end $$;

create or replace function get_booking(p_reference text, p_phone text) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(b) - 'user_id' - 'updated_at' from service_bookings b where b.reference = upper(p_reference) and b.phone = p_phone;
$$;

create or replace function update_booking(p_id uuid, p_status booking_status, p_confirmed_for timestamptz, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Administrator access required.'; end if;
  if p_status = 'confirmed' and p_confirmed_for is null then raise exception 'Choose the agreed date and time.'; end if;
  update service_bookings set status = p_status, confirmed_for = coalesce(p_confirmed_for, confirmed_for),
    staff_note = coalesce(nullif(trim(p_note), ''), staff_note), updated_at = now()
  where id = p_id;
  if not found then raise exception 'Booking not found.'; end if;
end $$;

-- ───────── Back-in-stock requests ─────────
create table stock_alerts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  customer_name text check (length(customer_name) <= 120),
  phone text not null check (phone ~ '^254(7|1)[0-9]{8}$'),
  created_at timestamptz not null default now(),
  notified_at timestamptz
);
create unique index stock_alerts_waiting on stock_alerts (product_id, phone) where notified_at is null;
alter table stock_alerts enable row level security;
create policy "admin read stock alerts" on stock_alerts for select using (is_admin());
create policy "admin update stock alerts" on stock_alerts for update using (is_admin()) with check (is_admin());

create or replace function request_stock_alert(p_product_id uuid, p_phone text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_phone !~ '^254(7|1)[0-9]{8}$' then raise exception 'Please enter a valid Safaricom number, e.g. 0712 345 678.'; end if;
  perform 1 from products where id = p_product_id and not archived;
  if not found then raise exception 'Product not found.'; end if;
  if (select count(*) from stock_alerts where phone = p_phone and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many requests from this number today.';
  end if;
  insert into stock_alerts (product_id, phone, customer_name) values (p_product_id, p_phone, nullif(left(trim(coalesce(p_name, '')), 120), ''))
  on conflict (product_id, phone) where notified_at is null do nothing;
end $$;

-- ───────── Best sellers on the website ─────────
create or replace function best_sellers(p_limit int default 8) returns table (product_id uuid, sold bigint)
language sql stable security definer set search_path = public as $$
  select i.product_id, sum(i.quantity)::bigint as sold
  from order_items i join orders o on o.id = i.order_id join products p on p.id = i.product_id
  where o.payment_status = 'paid' and not o.is_demo and o.created_at > now() - interval '90 days' and not p.archived
  group by i.product_id order by sold desc limit least(greatest(p_limit, 1), 24);
$$;

grant execute on function create_booking(jsonb) to anon, authenticated;
grant execute on function get_booking(text, text) to anon, authenticated;
grant execute on function request_stock_alert(uuid, text, text) to anon, authenticated;
grant execute on function best_sellers(int) to anon, authenticated;
