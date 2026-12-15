// Safaricom Daraja (M-Pesa Express / STK Push) helpers. Server-side only.
// Required secrets: MPESA_ENV (sandbox|production), MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET,
// MPESA_SHORTCODE, MPESA_PASSKEY, MPESA_CALLBACK_URL, MPESA_CALLBACK_TOKEN.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`Missing server secret ${k}`);
  return v;
};

export const MPESA_ENV = (Deno.env.get('MPESA_ENV') ?? 'sandbox') as 'sandbox' | 'production';
const BASE = MPESA_ENV === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';

export const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Service-role client: bypasses RLS. Never expose this key to browsers. */
export const admin = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

let cached: { token: string; exp: number } | null = null;
export async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const basic = btoa(`${env('MPESA_CONSUMER_KEY')}:${env('MPESA_CONSUMER_SECRET')}`);
  const r = await fetch(`${BASE}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${basic}` } });
  if (!r.ok) throw new Error(`Daraja auth failed (${r.status})`);
  const j = await r.json();
  cached = { token: j.access_token, exp: Date.now() + Number(j.expires_in ?? 3599) * 1000 };
  return cached.token;
}

function timestamp() {
  // Daraja expects EAT (UTC+3), format YYYYMMDDHHmmss
  const d = new Date(Date.now() + 3 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

function credentials() {
  const shortcode = env('MPESA_SHORTCODE');
  const ts = timestamp();
  return { shortcode, ts, password: btoa(`${shortcode}${env('MPESA_PASSKEY')}${ts}`) };
}

export async function stkPush(opts: { phone: string; amount: number; reference: string; description: string }) {
  const { shortcode, ts, password } = credentials();
  const callback = new URL(env('MPESA_CALLBACK_URL'));
  callback.searchParams.set('token', env('MPESA_CALLBACK_TOKEN'));
  const r = await fetch(`${BASE}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: ts,
      TransactionType: Deno.env.get('MPESA_TRANSACTION_TYPE') ?? 'CustomerPayBillOnline',
      Amount: Math.ceil(opts.amount),
      PartyA: opts.phone,
      PartyB: Deno.env.get('MPESA_PARTY_B') ?? shortcode,
      PhoneNumber: opts.phone,
      CallBackURL: callback.toString(),
      AccountReference: opts.reference.slice(0, 12),
      TransactionDesc: opts.description.slice(0, 13),
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ResponseCode !== '0') throw new Error(j.errorMessage ?? j.ResponseDescription ?? `STK Push failed (${r.status})`);
  return j as { MerchantRequestID: string; CheckoutRequestID: string; CustomerMessage: string };
}

export async function stkQuery(checkoutRequestId: string) {
  const { shortcode, ts, password } = credentials();
  const r = await fetch(`${BASE}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ BusinessShortCode: shortcode, Password: password, Timestamp: ts, CheckoutRequestID: checkoutRequestId }),
  });
  const j = await r.json().catch(() => ({}));
  // While the customer hasn't responded yet Daraja returns an error ("The transaction is being processed").
  return { ok: r.ok, resultCode: j.ResultCode !== undefined ? Number(j.ResultCode) : null, resultDesc: j.ResultDesc ?? j.errorMessage ?? null };
}
