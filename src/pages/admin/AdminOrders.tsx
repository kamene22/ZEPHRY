import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useStore } from '../../state/store';
import { useAdmin } from './Admin';
import { MapLink, Modal } from '../../components/ui';
import { WhatsAppIcon } from '../../components/Icon';
import { OrderTimeline } from '../Order';
import { displayPhone, formatDate, formatKsh, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '../../lib/format';
import { waLink } from '../../lib/whatsapp';
import type { Order, OrderStatus } from '../../types';

const payLabel = (o: Order) => (o.payment_method === 'pay_on_collection' && o.payment_status !== 'paid' && o.payment_status !== 'refunded' ? 'Pay at collection' : PAYMENT_STATUS_LABEL[o.payment_status]);
const PAY_TAG: Record<string, string> = { paid: 'tag-ok', refunded: 'tag-info', processing: 'tag-warn', pending: 'tag-warn', failed: 'tag-bad', cancelled: 'tag-bad' };

/** Unpaid pay-on-collection orders can be prepared; they are marked collected only once paid. */
export const toFulfil = (o: Order) => !['delivered', 'cancelled'].includes(o.status) && (o.payment_status === 'paid' || o.payment_method === 'pay_on_collection');

function nextStatuses(o: Order): OrderStatus[] {
  if (o.status === 'cancelled' || o.status === 'delivered') return [];
  if (o.payment_method === 'pay_on_collection') {
    const flow: OrderStatus[] = ['received', 'processing', 'ready_for_collection', ...(o.payment_status === 'paid' ? ['delivered' as const] : [])];
    return [...flow.slice(flow.indexOf(o.status) + 1), 'cancelled'];
  }
  if (o.payment_status !== 'paid') return ['cancelled'];
  const flow: OrderStatus[] = o.fulfilment === 'collection'
    ? ['payment_confirmed', 'processing', 'ready_for_collection', 'delivered']
    : ['payment_confirmed', 'processing', 'dispatched', 'delivered'];
  return [...flow.slice(flow.indexOf(o.status) + 1), 'cancelled'];
}

function customerMessage(o: Order, status: OrderStatus, location?: string) {
  const s: Partial<Record<OrderStatus, string>> = {
    payment_confirmed: `Hello ${o.customer_name}, we have received your payment for order ${o.reference}. We are preparing it now.\n\nZephyr Tai`,
    processing: `Hello ${o.customer_name}, your order ${o.reference} is being processed.\n\nZephyr Tai`,
    ready_for_collection: `Hello ${o.customer_name}, your order ${o.reference} is ready for collection at ${location ?? 'our shop'}. Please bring your order reference.${o.payment_method === 'pay_on_collection' && o.payment_status !== 'paid' ? ` The amount to pay at the counter is KSh ${o.total.toLocaleString()}.` : ''}\n\nZephyr Tai`,
    dispatched: `Hello ${o.customer_name}, your order ${o.reference} has been dispatched.\n\nZephyr Tai`,
    delivered: `Hello ${o.customer_name}, thank you for collecting/receiving order ${o.reference}. Ride safe!\n\nZephyr Tai`,
    cancelled: `Hello ${o.customer_name}, your order ${o.reference} has been cancelled. Please contact us if you have questions.\n\nZephyr Tai`,
  };
  return s[status] ?? `Hello ${o.customer_name}, update on order ${o.reference}: ${ORDER_STATUS_LABEL[status]}.`;
}

function OrderDetail({ order, onClose }: { order: Order; onClose: () => void }) {
  const { refresh } = useAdmin();
  const { settings } = useStore();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const loc = settings.collectionLocations.find((l) => l.id === order.collection_location_id);
  const zone = settings.deliveryZones.find((z) => z.id === order.delivery_zone_id);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await fn(); await refresh(); onClose(); } catch (e) { setErr(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Order ${order.reference}`} onClose={onClose}>
      {order.needs_attention && <div className="form-error" style={{ marginBottom: 14 }}><b>Needs attention:</b> {order.needs_attention}</div>}
      {err && <div className="form-error" style={{ marginBottom: 14 }}>{err}</div>}
      <div className="grid-2">
        <div>
          <h3>Customer</h3>
          <p className="small">{order.customer_name}<br />{displayPhone(order.phone)}{order.email && <><br />{order.email}</>}</p>
          <h3>{order.fulfilment === 'collection' ? 'Collection' : 'Delivery'}</h3>
          <p className="small">{order.fulfilment === 'collection' ? loc?.name ?? 'Not set' : <>{zone ? `${zone.area}, ${zone.county}` : 'Not set'}<br />{order.delivery_address && <MapLink address={zone ? `${order.delivery_address}, ${zone.area}, ${zone.county}` : order.delivery_address}>{order.delivery_address}</MapLink>}{order.delivery_instructions && <><br /><i>{order.delivery_instructions}</i></>}</>}</p>
          <h3>Payment</h3>
          <p className="small"><span className={`tag ${PAY_TAG[order.payment_status]}`}>{payLabel(order)}</span>{order.payment_method === 'pay_on_collection' && <span className="muted"> · paying in the shop</span>}</p>
          {order.payment_method === 'pay_on_collection' && order.payment_status !== 'paid' && order.payment_status !== 'refunded' && order.status !== 'cancelled' && (
            <div className="counter-pay">
              <p className="xsmall muted" style={{ margin: '0 0 8px' }}>Parts are set aside. When the customer pays {formatKsh(order.total)} at the counter, record it here:</p>
              <div className="row">
                {(['cash', 'card'] as const).map((m) => (
                  <button key={m} className="btn btn-gold btn-sm" disabled={busy}
                    onClick={() => { if (confirm(`Record ${formatKsh(order.total)} paid by ${m} for order ${order.reference}?`)) act(() => api.admin.recordCounterPayment(order.id, m, note || null)); }}>
                    Paid by {m}
                  </button>
                ))}
              </div>
            </div>
          )}
          {order.payments.map((p) => (
            <div key={p.id} className="xsmall muted" style={{ marginBottom: 6 }}>
              {formatDate(p.created_at)} · {formatKsh(p.amount)} · {displayPhone(p.phone)} · <b>{PAYMENT_STATUS_LABEL[p.status]}</b>
              {p.mpesa_receipt && <> · Receipt <b>{p.mpesa_receipt}</b></>}{p.result_desc && <><br />{p.result_desc}</>}
            </div>
          ))}
        </div>
        <div>
          <h3>Status</h3>
          <OrderTimeline order={order} />
        </div>
      </div>
      <h3 style={{ marginTop: 10 }}>Items</h3>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Product</th><th className="num">Qty</th><th className="num">Unit</th><th className="num">Total</th></tr></thead>
        <tbody>
          {order.items.map((it) => <tr key={it.product_id}><td className="small">{it.name}<div className="xsmall muted">SKU {it.sku}{it.fitment_note && ` · ${it.fitment_note}`}</div></td><td className="num">{it.quantity}</td><td className="num small">{formatKsh(it.unit_price)}</td><td className="num small">{formatKsh(it.unit_price * it.quantity)}</td></tr>)}
          {order.items.filter((it) => it.fitting_fee).map((it) => <tr key={`fit-${it.product_id}`}><td className="small">Fitting: {it.name}</td><td className="num">{it.quantity}</td><td className="num small">{formatKsh(it.fitting_fee! / it.quantity)}</td><td className="num small">{formatKsh(it.fitting_fee!)}</td></tr>)}
          <tr><td colSpan={3} className="num small">Delivery</td><td className="num small">{formatKsh(order.delivery_fee)}</td></tr>
          <tr><td colSpan={3} className="num"><b>Total</b></td><td className="num"><b>{formatKsh(order.total)}</b></td></tr>
        </tbody>
      </table></div>

      {nextStatuses(order).length > 0 && (
        <div style={{ marginTop: 20 }}>
          <h3>Update status</h3>
          <input className="input" placeholder="Internal note (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ marginBottom: 10 }} />
          <div className="row">
            {nextStatuses(order).map((s) => (
              <button key={s} disabled={busy} className={`btn btn-sm ${s === 'cancelled' ? 'btn-outline' : 'btn-navy'}`}
                onClick={() => { if (s === 'cancelled' && !confirm(`Cancel order ${order.reference}?${order.stock_deducted ? ' Stock will be returned to inventory.' : ''}`)) return; act(() => api.admin.updateOrderStatus(order.id, s, note || null)); }}>
                Mark {s === 'delivered' && order.fulfilment === 'collection' ? 'Collected' : ORDER_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          {order.payment_method === 'pay_on_collection' && order.payment_status !== 'paid' && <p className="xsmall muted" style={{ marginTop: 8 }}>Record the payment before marking it collected.</p>}
          <p className="xsmall muted" style={{ marginTop: 8 }}>After updating, notify the customer:</p>
        </div>
      )}
      <div className="row" style={{ marginTop: 8 }}>
        <a className="btn btn-wa btn-sm" target="_blank" rel="noopener" href={waLink(order.phone, customerMessage(order, order.status, loc?.name))}><WhatsAppIcon size={16} /> Send current status on WhatsApp</a>
        {order.payment_status === 'paid' && (
          <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => {
            const n = prompt('Refund note (e.g. M-Pesa reversal reference). Refunds are processed in the M-Pesa portal; this only records it.');
            if (n) act(() => api.admin.markRefunded(order.id, n));
          }}>Record refund</button>
        )}
      </div>
    </Modal>
  );
}

export default function AdminOrders() {
  const { orders } = useAdmin();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const view = sp.get('view') ?? (sp.get('attention') ? 'attention' : 'all');
  const filtered = orders.filter((o) => {
    if (view === 'open' && !toFulfil(o)) return false;
    if (view === 'unpaid' && o.payment_status === 'paid') return false;
    if (view === 'attention' && !o.needs_attention) return false;
    if (q) { const s = q.toLowerCase(); return o.reference.toLowerCase().includes(s) || o.customer_name.toLowerCase().includes(s) || o.phone.includes(s.replace(/\D/g, '') || '§'); }
    return true;
  });
  const current = orders.find((o) => o.id === open);

  return (
    <>
      <h1>Orders</h1>
      <div className="row" style={{ marginBottom: 16 }}>
        <input className="input" style={{ maxWidth: 320 }} placeholder="Search reference, name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">
          {[['all', 'All'], ['open', 'To fulfil'], ['unpaid', 'Unpaid'], ['attention', 'Needs attention']].map(([k, l]) => (
            <button key={k} className={`chip${view === k ? ' on' : ''}`} onClick={() => setSp(k === 'all' ? {} : { view: k })}>{l}</button>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Reference</th><th>Date</th><th>Customer</th><th>Method</th><th>Payment</th><th>Status</th><th className="num">Total</th></tr></thead>
          <tbody>
            {filtered.map((o) => (
              <tr key={o.id} onClick={() => setOpen(o.id)} style={{ cursor: 'pointer' }}>
                <td><b>{o.reference}</b>{o.needs_attention && <span className="tag tag-bad" style={{ marginLeft: 6 }}>!</span>}{o.is_demo && <span className="xsmall muted"> demo</span>}</td>
                <td className="small">{formatDate(o.created_at)}</td>
                <td className="small">{o.customer_name}<div className="xsmall muted">{displayPhone(o.phone)}</div></td>
                <td className="small">{o.fulfilment === 'collection' ? 'Collection' : 'Delivery'}{o.payment_method === 'pay_on_collection' && <div className="xsmall muted">Pay in shop</div>}</td>
                <td><span className={`tag ${PAY_TAG[o.payment_status]}`}>{payLabel(o)}</span></td>
                <td><span className="tag tag-info">{o.status === 'delivered' && o.fulfilment === 'collection' ? 'Collected' : ORDER_STATUS_LABEL[o.status]}</span></td>
                <td className="num">{formatKsh(o.total)}</td>
              </tr>
            ))}
            {!filtered.length && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 32 }}>No orders found.</td></tr>}
          </tbody>
        </table>
      </div>
      {current && <OrderDetail order={current} onClose={() => setOpen(null)} />}
    </>
  );
}
