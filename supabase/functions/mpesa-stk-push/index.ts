// POST { orderId, phone } → sends an STK Push for the order total (amount read from the database, never the client).
import { admin, cors, json, MPESA_ENV, stkPush } from '../_shared/daraja.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const { orderId, phone } = await req.json();
    if (typeof orderId !== 'string' || !/^254(7|1)\d{8}$/.test(String(phone))) return json({ error: 'Invalid request.' }, 400);

    const db = admin();
    const { data: order, error } = await db.from('orders').select('id, reference, total, status, payment_status, created_at').eq('id', orderId).single();
    if (error || !order) return json({ error: 'Order not found.' }, 404);
    if (order.payment_status === 'paid') return json({ error: 'This order is already paid.' }, 409);
    if (order.status === 'cancelled') return json({ error: 'This order was cancelled.' }, 409);
    if (Date.now() - new Date(order.created_at).getTime() > 24 * 3600_000) return json({ error: 'This order has expired. Please place a new order.' }, 409);

    // Rate-limit: one active request per order per 30 seconds.
    const { data: recent } = await db.from('payments').select('id').eq('order_id', order.id).eq('status', 'processing')
      .gte('created_at', new Date(Date.now() - 30_000).toISOString());
    if (recent?.length) return json({ error: 'A payment request was just sent. Check your phone or wait 30 seconds to retry.' }, 429);

    const res = await stkPush({ phone, amount: Number(order.total), reference: order.reference, description: 'ZephyrTai' });
    await db.from('payments').insert({
      order_id: order.id, amount: order.total, phone, status: 'processing', environment: MPESA_ENV,
      merchant_request_id: res.MerchantRequestID, checkout_request_id: res.CheckoutRequestID,
    });
    await db.from('orders').update({ payment_status: 'processing' }).eq('id', order.id).neq('payment_status', 'paid');
    return json({ checkoutRequestId: res.CheckoutRequestID, customerMessage: res.CustomerMessage });
  } catch (e) {
    console.error('stk-push', e);
    return json({ error: e instanceof Error ? e.message : 'Payment request failed.' }, 502);
  }
});
