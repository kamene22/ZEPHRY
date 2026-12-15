// POST { orderId } → reconciles a "processing" payment with Daraja's STK Query (used when a callback is late or lost).
// Never marks an order paid here: a successful query only confirms when the callback's receipt is already on file;
// otherwise the order is flagged for staff to reconcile against the M-Pesa statement.
import { admin, cors, json, stkQuery } from '../_shared/daraja.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { orderId } = await req.json();
    const db = admin();
    const { data: pay } = await db.from('payments').select('id, order_id, checkout_request_id, created_at, status')
      .eq('order_id', orderId).eq('status', 'processing').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!pay?.checkout_request_id) return json({ status: 'none' });
    if (Date.now() - new Date(pay.created_at).getTime() < 20_000) return json({ status: 'waiting' });

    const q = await stkQuery(pay.checkout_request_id);
    if (q.resultCode === null) return json({ status: 'waiting' });
    if (q.resultCode === 0) {
      // Paid per Safaricom but no callback (which carries the receipt number) yet.
      await db.from('orders').update({ needs_attention: 'STK query reports payment success but no callback/receipt received yet. Reconcile with M-Pesa statement.' }).eq('id', pay.order_id);
      return json({ status: 'awaiting_callback' });
    }
    await db.rpc('fail_payment', { p_checkout_request_id: pay.checkout_request_id, p_result_code: q.resultCode, p_desc: q.resultDesc ?? '' });
    return json({ status: 'failed' });
  } catch (e) {
    console.error('mpesa-query', e);
    return json({ error: 'Could not check payment status.' }, 502);
  }
});
