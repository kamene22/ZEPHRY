import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useStore } from '../state/store';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { MapLink, PageHead, Spinner } from '../components/ui';
import { displayPhone, formatDate, formatKsh, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, normaliseKenyanPhone, telHref } from '../lib/format';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo } from '../lib/seo';
import type { Order, OrderStatus } from '../types';

const KEY = 'zt-order-phones';
export function rememberOrderPhone(ref: string, phone: string) {
  try { const m = JSON.parse(localStorage.getItem(KEY) ?? '{}'); m[ref] = phone; localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* ignore */ }
}
const recalled = (ref: string): string | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}')[ref] ?? null; } catch { return null; } };

const FLOW: Record<'collection' | 'delivery' | 'pay_on_collection', OrderStatus[]> = {
  collection: ['received', 'payment_confirmed', 'processing', 'ready_for_collection', 'delivered'],
  delivery: ['received', 'payment_confirmed', 'processing', 'dispatched', 'delivered'],
  // Paid at the counter, so there is no separate payment step before collection.
  pay_on_collection: ['received', 'processing', 'ready_for_collection', 'delivered'],
};
const stepLabel = (s: OrderStatus, f: 'collection' | 'delivery') => (s === 'delivered' && f === 'collection' ? 'Collected' : ORDER_STATUS_LABEL[s]);

export function OrderTimeline({ order }: { order: Order }) {
  if (order.status === 'cancelled') return <p className="tag tag-bad">Order cancelled</p>;
  const flow = FLOW[order.payment_method === 'pay_on_collection' ? 'pay_on_collection' : order.fulfilment];
  const cur = flow.indexOf(order.status);
  return (
    <ol className="timeline">
      {flow.map((s, i) => {
        const ev = [...order.history].reverse().find((h) => h.status === s);
        return (
          <li key={s} className={i < cur ? 'done' : i === cur ? 'current' : ''}>
            <span className="dot" />
            <strong>{stepLabel(s, order.fulfilment)}</strong>
            {ev && <div className="xsmall muted">{formatDate(ev.at)}{ev.note ? ` · ${ev.note}` : ''}</div>}
          </li>
        );
      })}
    </ol>
  );
}

export default function OrderPage() {
  const { reference = '' } = useParams();
  const loc = useLocation() as { state?: { justPlaced?: boolean; stkError?: string | null } };
  const { settings, reload } = useStore();
  const [phone, setPhone] = useState<string | null>(() => recalled(reference));
  const [phoneInput, setPhoneInput] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'notfound'>('loading');
  const [payPhone, setPayPhone] = useState('');
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(loc.state?.stkError ?? null);
  const pollStart = useRef(Date.now());
  useSeo({ title: `Order ${reference}`, noindex: true });

  const load = useCallback(async () => {
    if (!phone) { setState('idle'); return; }
    const o = await api.getOrder(reference, phone);
    if (!o) { setState('notfound'); return; }
    setOrder(o); setState('idle');
    setPayPhone((p) => p || o.phone);
  }, [reference, phone]);
  useEffect(() => { load(); }, [load]);

  // Poll while the STK Push is in progress; after 25s also ask the server to reconcile with Daraja.
  const processing = order?.payment_status === 'processing';
  useEffect(() => {
    if (!processing) return;
    pollStart.current = Date.now();
    let n = 0;
    const t = setInterval(async () => {
      n++;
      const elapsed = Date.now() - pollStart.current;
      if (elapsed > 180_000) { clearInterval(t); return; }
      if (elapsed > 25_000 && n % 3 === 0 && order) await api.refreshPayment(order.id).catch(() => {});
      load();
    }, 3000);
    return () => clearInterval(t);
  }, [processing, load, order]);

  useEffect(() => { if (order?.payment_status === 'paid') reload(); }, [order?.payment_status, reload]);

  const pay = async () => {
    if (!order) return;
    setPayBusy(true); setPayError(null);
    try { await api.startMpesaPayment(order.id, payPhone); await load(); }
    catch (e) { setPayError(e instanceof Error ? e.message : 'Could not send payment request.'); }
    finally { setPayBusy(false); }
  };
  const simulate = async (outcome: 'success' | 'failed' | 'cancelled') => {
    if (!order || !api.simulateMpesaCallback) return;
    setPayBusy(true);
    try { await api.simulateMpesaCallback(order.id, outcome); await load(); } finally { setPayBusy(false); }
  };

  if (!phone || state === 'notfound') return (
    <>
      <PageHead title="Track your order" crumbs={[{ label: 'Home', to: '/' }, { label: 'Order' }]} />
      <div className="container section" style={{ maxWidth: 520 }}>
        <form className="panel stack" onSubmit={(e) => { e.preventDefault(); const n = normaliseKenyanPhone(phoneInput); if (n) { setState('loading'); setPhone(n); } }}>
          {state === 'notfound' && <div className="form-error">We couldn't find order {reference} with that phone number.</div>}
          <p>Enter the phone number used for order <b>{reference}</b>.</p>
          <input className="input" type="tel" inputMode="tel" placeholder="0712 345 678" value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} />
          <button className="btn btn-navy">View order</button>
        </form>
      </div>
    </>
  );
  if (!order) return <div className="container" style={{ padding: 80 }}><Spinner /></div>;

  const location = settings.collectionLocations.find((l) => l.id === order.collection_location_id);
  const zone = settings.deliveryZones.find((z) => z.id === order.delivery_zone_id);
  const paid = order.payment_status === 'paid' || order.payment_status === 'refunded';
  const lastPayment = order.payments[0];
  const onCollect = order.payment_method === 'pay_on_collection';
  const payLabel = onCollect && !paid ? 'Pay when you collect' : PAYMENT_STATUS_LABEL[order.payment_status];
  const payTag = { paid: 'tag-ok', refunded: 'tag-info', processing: 'tag-warn', pending: 'tag-warn', failed: 'tag-bad', cancelled: 'tag-bad' }[order.payment_status];

  return (
    <>
      <PageHead title={paid ? 'Thank you, order confirmed' : onCollect ? 'Thank you, order received' : 'Complete your payment'} crumbs={[{ label: 'Home', to: '/' }, { label: `Order ${order.reference}` }]}>
        <div className="row" style={{ marginTop: 10 }}><span className="small muted">Order reference</span> <span className="ref">{order.reference}</span></div>
      </PageHead>
      <div className="container two-col">
        <div className="stack" style={{ gap: 20 }}>
          {/* Payment */}
          {order.status !== 'cancelled' && !paid && onCollect && (
            <section className="panel" style={{ borderTop: '3px solid var(--gold)' }}>
              <h2>Pay when you collect</h2>
              <p>We have set your parts aside. Bring your order reference <b>{order.reference}</b> to {location ? <b>{location.name}</b> : 'our shop'} and pay <b>{formatKsh(order.total)}</b> by cash or card at the counter.</p>
              <p className="small muted" style={{ margin: 0 }}>
                {order.status === 'ready_for_collection' ? 'Your order is ready for collection.' : 'The status below changes to "Ready for collection" when your order is ready.'}{' '}
                Questions? Call <a href={telHref(settings.business.phone)}>{displayPhone(settings.business.phone)}</a> or use the WhatsApp button on this page.
              </p>
            </section>
          )}

          {order.status !== 'cancelled' && order.fitting_total ? (
            <section className="panel">
              <h2>Fitting at our workshop</h2>
              <p style={{ margin: 0 }}>Bring your motorcycle when you collect and our mechanics fit the parts. Call <a href={telHref(settings.business.phone)}>{displayPhone(settings.business.phone)}</a> or WhatsApp us first to agree a time, so a mechanic is free when you arrive.</p>
            </section>
          ) : null}

          {order.status !== 'cancelled' && !paid && !onCollect && (
            <section className="panel pay-status" aria-live="polite">
              {order.payment_status === 'processing' ? (
                <>
                  <Spinner />
                  <h2>Check your phone</h2>
                  <p className="muted">An M-Pesa request for <b>{formatKsh(order.total)}</b> has been sent to <b>{displayPhone(lastPayment?.phone ?? order.phone)}</b>. Enter your M-Pesa PIN to complete payment. This page updates automatically.</p>
                  {api.mode === 'demo' && (
                    <div className="simulator">
                      <b>Demo payment simulator</b>
                      <p className="small muted" style={{ margin: '4px 0 10px' }}>Stands in for Safaricom's callback. Not a real payment.</p>
                      <div className="row">
                        <button className="btn btn-navy btn-sm" disabled={payBusy} onClick={() => simulate('success')}>Simulate successful payment</button>
                        <button className="btn btn-outline btn-sm" disabled={payBusy} onClick={() => simulate('cancelled')}>Customer cancels</button>
                        <button className="btn btn-outline btn-sm" disabled={payBusy} onClick={() => simulate('failed')}>Payment fails</button>
                      </div>
                    </div>
                  )}
                  <p className="small" style={{ marginTop: 16 }}>No prompt? <button className="btn-text" onClick={pay} disabled={payBusy}>Send it again</button></p>
                </>
              ) : (
                <>
                  {(order.payment_status === 'failed' || order.payment_status === 'cancelled') && (
                    <div className="form-error" style={{ marginBottom: 14 }}>
                      Payment {order.payment_status === 'cancelled' ? 'was cancelled' : 'failed'}{lastPayment?.result_desc ? `: ${lastPayment.result_desc}` : ''}. You can try again.
                    </div>
                  )}
                  {payError && <div className="form-error" style={{ marginBottom: 14 }}>{payError}</div>}
                  <h2>Pay {formatKsh(order.total)} with <span className="mpesa-mark">M-PESA</span></h2>
                  <div className="row" style={{ justifyContent: 'center', maxWidth: 420, margin: '14px auto 0' }}>
                    <input className="input" style={{ flex: 1 }} type="tel" inputMode="tel" value={payPhone} onChange={(e) => setPayPhone(e.target.value)} aria-label="M-Pesa phone number" />
                    <button className="btn btn-gold" onClick={pay} disabled={payBusy}>{payBusy ? <Spinner small /> : 'Send M-Pesa request'}</button>
                  </div>
                </>
              )}
            </section>
          )}

          {paid && (
            <section className="panel" style={{ borderTop: '3px solid var(--ok)' }}>
              <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                <span className="tag tag-ok paid-check" style={{ padding: 8 }}><Icon name="check" size={20} strokeWidth={2} /></span>
                <div>
                  <h2 style={{ marginBottom: 4 }}>Payment received</h2>
                  <p className="muted" style={{ margin: 0 }}>
                    {lastPayment?.mpesa_receipt ? <>M-Pesa receipt <b>{lastPayment.mpesa_receipt}</b>. </> : onCollect ? 'Paid at the counter. ' : null}
                    {order.fulfilment === 'collection' ? "We'll let you know when your order is ready for collection." : 'Our team will confirm delivery timing with you.'}
                  </p>
                </div>
              </div>
            </section>
          )}

          <section className="panel">
            <h2>Order status</h2>
            <OrderTimeline order={order} />
          </section>

          <section className="panel">
            <h2>{order.fulfilment === 'collection' ? 'Collection' : 'Delivery'} details</h2>
            {order.fulfilment === 'collection' ? (
              location ? <p><b>{location.name}</b><br /><MapLink address={location.address} /><br /><span className="small muted">{location.hours}</span><br /><span className="small muted">{location.instructions}</span></p> : <p>Collection point details unavailable.</p>
            ) : (
              <p>{zone ? <><b>{zone.area}</b>, {zone.county}<br /></> : null}{order.delivery_address && <MapLink address={zone ? `${order.delivery_address}, ${zone.area}, ${zone.county}` : order.delivery_address}>{order.delivery_address}</MapLink>}{order.delivery_instructions && <><br /><span className="small muted">Instructions: {order.delivery_instructions}</span></>}</p>
            )}
            <p className="small muted" style={{ margin: 0 }}>{order.customer_name} · {displayPhone(order.phone)}{order.email ? ` · ${order.email}` : ''}</p>
          </section>
        </div>

        <aside className="panel summary">
          <h2>Summary</h2>
          {order.items.map((it) => (
            <div className="summary-row" key={it.product_id} style={{ gap: 12 }}>
              <span className="small">{it.name} <span className="muted">× {it.quantity}</span><br /><span className="xsmall muted">SKU {it.sku}{it.fitting_fee ? ', fitted at our workshop' : ''}</span></span>
              <span className="small">{formatKsh(it.unit_price * it.quantity)}</span>
            </div>
          ))}
          <hr className="rule" style={{ margin: '10px 0' }} />
          {order.fitting_total ? <>
            <div className="summary-row"><span>Parts</span><span>{formatKsh(order.subtotal - order.fitting_total)}</span></div>
            <div className="summary-row"><span>Fitting at our workshop</span><span>{formatKsh(order.fitting_total)}</span></div>
          </> : <div className="summary-row"><span>Subtotal</span><span>{formatKsh(order.subtotal)}</span></div>}
          <div className="summary-row"><span>{order.fulfilment === 'delivery' ? 'Delivery' : 'Collection'}</span><span>{order.delivery_fee ? formatKsh(order.delivery_fee) : 'Free'}</span></div>
          <div className="summary-row summary-total"><span>Total</span><span>{formatKsh(order.total)}</span></div>
          <div className="summary-row"><span className="small">Payment</span><span className={`tag ${payTag}`}>{payLabel}</span></div>
          <div className="summary-row"><span className="small">Placed</span><span className="small">{formatDate(order.created_at)}</span></div>
          <a className="btn btn-outline btn-block" style={{ marginTop: 14 }} href={waLink(settings.business.whatsapp, waMessages.order(order.reference))} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Ask about this order</a>
          <Link to="/shop" className="btn-text small" style={{ display: 'block', textAlign: 'center', marginTop: 12 }}>Continue shopping</Link>
        </aside>
      </div>
    </>
  );
}
