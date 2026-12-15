// Daraja STK callback receiver. Deploy with --no-verify-jwt (Safaricom does not send a Supabase JWT).
// Protected by a secret token in the callback URL. A success callback is re-verified with an STK Query
// before the order is marked paid.
import { admin, env, stkQuery } from '../_shared/daraja.ts';

const ack = () => new Response(JSON.stringify({ ResultCode: 0, ResultDesc: 'Accepted' }), { headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method !== 'POST' || url.searchParams.get('token') !== env('MPESA_CALLBACK_TOKEN')) return new Response('Forbidden', { status: 403 });

  const db = admin();
  let body: any;
  try { body = await req.json(); } catch { return ack(); }
  const cb = body?.Body?.stkCallback;
  const checkoutId: string | undefined = cb?.CheckoutRequestID;
  await db.from('mpesa_callbacks').insert({ checkout_request_id: checkoutId ?? null, payload: body });
  if (!checkoutId) return ack();

  const code = Number(cb.ResultCode);
  if (code === 0) {
    const items: { Name: string; Value?: string | number }[] = cb.CallbackMetadata?.Item ?? [];
    const get = (n: string) => items.find((i) => i.Name === n)?.Value;
    const receipt = String(get('MpesaReceiptNumber') ?? '');
    const amount = Number(get('Amount') ?? 0);

    // Independent verification with Safaricom before trusting the callback.
    const check = await stkQuery(checkoutId);
    if (check.resultCode !== 0) {
      console.error('callback/query mismatch', checkoutId, check);
      await db.from('orders').update({ needs_attention: `Callback reported success but STK query returned: ${check.resultDesc}` })
        .eq('id', (await db.from('payments').select('order_id').eq('checkout_request_id', checkoutId).single()).data?.order_id);
      return ack();
    }
    const { error } = await db.rpc('confirm_payment', { p_checkout_request_id: checkoutId, p_receipt: receipt, p_amount: amount, p_payload: body });
    if (error) console.error('confirm_payment', error);
  } else {
    const { error } = await db.rpc('fail_payment', { p_checkout_request_id: checkoutId, p_result_code: code, p_desc: String(cb.ResultDesc ?? '') });
    if (error) console.error('fail_payment', error);
  }
  return ack();
});
