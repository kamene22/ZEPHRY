-- Pay on collection: customers can order online and pay in the shop when they collect.
--   * orders.payment_method: 'mpesa' (default, unchanged behaviour) or 'pay_on_collection' (collection orders only).
--   * create_order() sets the parts aside straight away for pay-on-collection orders (stock_deducted = true),
--     so they cannot sell out before the customer arrives. Cancelling returns them, as before.
--   * update_order_status() lets staff move an unpaid pay-on-collection order to processing / ready for collection.
--   * record_counter_payment() is how staff mark one paid (cash or card at the counter). Admins only, logged.
--   * confirm_payment() no longer takes stock a second time if the order already holds it.

create type payment_method as enum ('mpesa', 'pay_on_collection');
alter table orders add column payment_method payment_method not null default 'mpesa';
alter table orders add constraint pay_on_collection_is_collection check (payment_method = 'mpesa' or fulfilment = 'collection');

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

  if o.stock_deducted then
    update orders set payment_status = 'paid', status = case when status = 'received' then 'payment_confirmed' else status end where id = o.id;
  elsif short = '' then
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

create or replace function update_order_status(p_order_id uuid, p_status order_status, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare o orders%rowtype; it record; v_balance int;
begin
  if not is_admin() then raise exception 'Administrator access required.'; end if;
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if p_status not in ('cancelled', 'received') and o.payment_status <> 'paid'
     and not (o.payment_method = 'pay_on_collection' and p_status in ('processing', 'ready_for_collection')) then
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

create or replace function record_counter_payment(p_order_id uuid, p_method text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare o orders%rowtype;
begin
  if not is_admin() then raise exception 'Administrator access required.'; end if;
  if p_method not in ('cash', 'card') then raise exception 'Choose cash or card.'; end if;
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.payment_method <> 'pay_on_collection' then raise exception 'This order is paid with M-Pesa, not at the counter.'; end if;
  if o.payment_status = 'paid' then raise exception 'This order is already paid.'; end if;
  if o.status = 'cancelled' then raise exception 'This order was cancelled.'; end if;
  -- The order keeps its status (received / processing / ready for collection); staff then mark it collected.
  update orders set payment_status = 'paid' where id = o.id;
  insert into order_events (order_id, status, note, actor)
  values (o.id, o.status,
          'Paid at the counter (' || p_method || ')' || coalesce(': ' || nullif(trim(p_note), ''), ''), auth.uid());
end $$;
