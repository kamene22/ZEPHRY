import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, useCart, useStore } from '../state/store';
import { useCartView } from './Cart';
import { api } from '../lib/api';
import { Icon } from '../components/Icon';
import { MapLink, PageHead, Spinner } from '../components/ui';
import { formatKsh, normaliseKenyanPhone } from '../lib/format';
import { useSeo } from '../lib/seo';
import { rememberOrderPhone } from './Order';
import type { Fulfilment, PaymentMethod } from '../types';
import { bikeLabel, COMPAT_LABEL } from '../lib/fitment';

const DRAFT = 'zt-checkout-draft';

export default function Checkout() {
  const { settings, catalog, loading, reload } = useStore();
  const { user } = useAuth();
  const cart = useCart();
  const { items, subtotal, parts, fitting, fitted, needsWorkshop } = useCartView();
  const navigate = useNavigate();
  useSeo({ title: 'Checkout', noindex: true });

  const saved = (() => { try { return JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}'); } catch { return {}; } })();
  const [name, setName] = useState<string>(saved.name ?? user?.name ?? '');
  const [phone, setPhone] = useState<string>(saved.phone ?? user?.phone ?? '');
  const [email, setEmail] = useState<string>(saved.email ?? user?.email ?? '');
  const [methodPick, setMethod] = useState<Fulfilment>(saved.method ?? 'collection');
  // Parts we fit are fitted at our workshop, so the order is collected there.
  const method: Fulfilment = needsWorkshop ? 'collection' : methodPick;
  const [locId, setLocId] = useState<string>(saved.locId ?? '');
  const [county, setCounty] = useState<string>(saved.county ?? '');
  const [zoneId, setZoneId] = useState<string>(saved.zoneId ?? '');
  const [address, setAddress] = useState<string>(saved.address ?? '');
  const [notes, setNotes] = useState<string>(saved.notes ?? '');
  const [pay, setPay] = useState<PaymentMethod>(saved.pay ?? 'mpesa');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => { sessionStorage.setItem(DRAFT, JSON.stringify({ name, phone, email, method, locId, county, zoneId, address, notes, pay })); }, [name, phone, email, method, locId, county, zoneId, address, notes, pay]);
  // Paying in the shop only makes sense when collecting.
  const payMethod: PaymentMethod = method === 'collection' ? pay : 'mpesa';
  const onCollect = payMethod === 'pay_on_collection';
  useEffect(() => { if (user) { setName((n) => n || user.name); setPhone((p) => p || user.phone || ''); setEmail((e) => e || user.email); } }, [user]);

  const locations = settings.collectionLocations.filter((l) => l.active);
  const zones = settings.deliveryZones.filter((z) => z.active);
  const counties = [...new Set(zones.map((z) => z.county))];
  useEffect(() => { if (!locId && locations.length === 1) setLocId(locations[0].id); }, [locations, locId]);
  const zone = zones.find((z) => z.id === zoneId);
  const fee = method === 'delivery' ? zone?.fee ?? 0 : 0;
  const lines = items.filter((i) => i.p && i.p.stock > 0);

  const phoneOk = !!normaliseKenyanPhone(phone);
  const errs = {
    name: name.trim().length < 2 ? 'Enter your name' : null,
    phone: !phoneOk ? 'Enter a valid Safaricom number, e.g. 0712 345 678' : null,
    email: email && !/^\S+@\S+\.\S+$/.test(email) ? 'Enter a valid email or leave blank' : null,
    loc: method === 'collection' && !locId ? 'Choose a collection point' : null,
    zone: method === 'delivery' && !zoneId ? 'Choose your delivery area' : null,
    address: method === 'delivery' && address.trim().length < 5 ? 'Enter your delivery address' : null,
  };
  const valid = Object.values(errs).every((e) => !e);

  if (!loading && !lines.length) return (
    <>
      <PageHead title="Checkout" />
      <div className="container section"><div className="empty"><h3>Nothing to check out</h3><p>Your cart is empty or items are out of stock.</p><Link to="/shop" className="btn btn-navy">Shop parts</Link></div></div>
    </>
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid || busy) return;
    setBusy(true); setError(null);
    try {
      const order = await api.createOrder({
        customer_name: name, phone, email: email || null, fulfilment: method,
        collection_location_id: method === 'collection' ? locId : null,
        delivery_zone_id: method === 'delivery' ? zoneId : null,
        delivery_address: method === 'delivery' ? address : null,
        delivery_instructions: notes || null,
        payment_method: payMethod,
        items: lines.map((i) => ({ product_id: i.p!.id, quantity: Math.min(i.line.quantity, i.p!.stock), fitment_note: i.compat && i.bike ? `${COMPAT_LABEL[i.compat]}: ${bikeLabel(i.bike, catalog)}` : null, fitting: fitted(i) })),
      });
      rememberOrderPhone(order.reference, order.phone);
      cart.clear();
      sessionStorage.removeItem(DRAFT);
      let stkError: string | null = null;
      if (!onCollect) {
        try { await api.startMpesaPayment(order.id, phone); } catch (err) { stkError = err instanceof Error ? err.message : 'Could not send M-Pesa request.'; }
      }
      navigate(`/order/${order.reference}`, { state: { justPlaced: true, stkError } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      reload();
    } finally { setBusy(false); }
  };

  const fe = (k: keyof typeof errs) => touched && errs[k] ? <span className="hint" style={{ color: 'var(--bad)' }}>{errs[k]}</span> : null;

  return (
    <>
      <PageHead title="Checkout" crumbs={[{ label: 'Cart', to: '/cart' }, { label: 'Checkout' }]} />
      <form className="container two-col" onSubmit={submit} noValidate>
        <div className="stack" style={{ gap: 20 }}>
          {!user && <p className="notice small">Checking out as a guest. <Link to="/account?next=/checkout">Sign in</Link> to save your order history (optional).</p>}

          <section className="panel">
            <h2>1. Your details</h2>
            <div className="stack">
              <div className="field"><label htmlFor="ck-name">Full name</label><input id="ck-name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />{fe('name')}</div>
              <div className="grid-2">
                <div className="field"><label htmlFor="ck-phone">{onCollect ? 'Phone number' : 'M-Pesa phone number'}</label><input id="ck-phone" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} />
                  {fe('phone') ?? <span className="hint">{onCollect ? 'So we can reach you about your order.' : "We'll send the M-Pesa payment request to this number."}</span>}</div>
                <div className="field"><label htmlFor="ck-email">Email <span className="muted">(optional)</span></label><input id="ck-email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />{fe('email')}</div>
              </div>
            </div>
          </section>

          <section className="panel">
            <h2>2. Collection or delivery</h2>
            <div className="choice-grid" role="radiogroup" aria-label="Fulfilment method">
              <label className={`choice${method === 'collection' ? ' on' : ''}`}>
                <input type="radio" name="method" aria-label="Collect from our shop" checked={method === 'collection'} onChange={() => setMethod('collection')} />
                <span><strong><Icon name="store" size={18} /> Collect from our shop</strong><span className="small muted">Free · Nairobi CBD</span></span>
              </label>
              <label className={`choice${method === 'delivery' ? ' on' : ''}`}>
                <input type="radio" name="method" aria-label="Delivery" checked={method === 'delivery'} onChange={() => setMethod('delivery')} disabled={!zones.length || needsWorkshop} />
                <span><strong><Icon name="truck" size={18} /> Delivery</strong><span className="small muted">{needsWorkshop ? 'Not with fitting: we fit parts at our workshop' : zones.length ? 'Fee depends on your area' : 'Not available yet'}</span></span>
              </label>
            </div>

            {method === 'collection' ? (
              <div className="stack" style={{ marginTop: 18 }}>
                {locations.map((l) => (
                  <label key={l.id} className={`choice${locId === l.id ? ' on' : ''}`}>
                    <input type="radio" name="loc" aria-label={l.name} checked={locId === l.id} onChange={() => setLocId(l.id)} />
                    <span><strong>{l.name}</strong><span className="small"><MapLink address={l.address} /></span><br /><span className="xsmall muted">{l.hours}</span><br /><span className="xsmall muted">{l.instructions}</span></span>
                  </label>
                ))}
                {fe('loc')}
              </div>
            ) : (
              <div className="stack" style={{ marginTop: 18 }}>
                <div className="grid-2">
                  <div className="field"><label htmlFor="ck-county">County</label>
                    <select id="ck-county" className="select" value={county} onChange={(e) => { setCounty(e.target.value); setZoneId(''); }}>
                      <option value="">Select county</option>{counties.map((c) => <option key={c}>{c}</option>)}
                    </select></div>
                  <div className="field"><label htmlFor="ck-zone">Town / area</label>
                    <select id="ck-zone" className="select" value={zoneId} disabled={!county} onChange={(e) => setZoneId(e.target.value)}>
                      <option value="">Select area</option>{zones.filter((z) => z.county === county).map((z) => <option key={z.id} value={z.id}>{z.area}, {formatKsh(z.fee)}</option>)}
                    </select>{fe('zone')}</div>
                </div>
                {zone?.notes && <p className="xsmall muted" style={{ margin: 0 }}>{zone.notes}</p>}
                <div className="field"><label htmlFor="ck-addr">Delivery address</label><textarea id="ck-addr" className="textarea" style={{ minHeight: 72 }} autoComplete="street-address" placeholder="Building, street, landmark" value={address} onChange={(e) => setAddress(e.target.value)} />{fe('address')}</div>
                <div className="field"><label htmlFor="ck-notes">Delivery instructions <span className="muted">(optional)</span></label><input id="ck-notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. call on arrival" /></div>
                <p className="xsmall muted" style={{ margin: 0 }}>Delivery timing will be confirmed by our team after your order.</p>
              </div>
            )}
          </section>

          <section className="panel">
            <h2>3. Payment</h2>
            <div className="choice-grid pay-options" role="radiogroup" aria-label="Payment method">
              <label className={`choice${payMethod === 'mpesa' ? ' on' : ''}`}>
                <input type="radio" name="pay" aria-label="Pay now with M-Pesa" checked={payMethod === 'mpesa'} onChange={() => setPay('mpesa')} />
                <span><strong><span className="mpesa-mark">M-PESA</span> Pay now</strong>
                  <span className="small muted">You'll get a prompt on {phoneOk ? <b>{phone}</b> : 'your phone'}. Enter your M-Pesa PIN to pay. We never see your PIN.</span></span>
              </label>
              <label className={`choice${onCollect ? ' on' : ''}${method !== 'collection' ? ' is-off' : ''}`}>
                <input type="radio" name="pay" aria-label="Pay when you collect" checked={onCollect} disabled={method !== 'collection'} onChange={() => setPay('pay_on_collection')} />
                <span><strong><Icon name="store" size={18} /> Pay when you collect</strong>
                  <span className="small muted">{method === 'collection' ? 'Cash or card at our counter. We set the parts aside for you when you order.' : 'Available when you collect from our shop.'}</span></span>
              </label>
            </div>
            {!onCollect && settings.paymentMode !== 'production' && (
              <p className="notice warn small" style={{ marginTop: 12 }}>
                {settings.paymentMode === 'demo' ? 'Demo mode: no real M-Pesa request will be sent. You can simulate the result on the next screen.' : 'M-Pesa sandbox (test) mode: no real money will be charged.'}
              </p>
            )}
          </section>
        </div>

        <aside className="panel summary">
          <h2>Review your order</h2>
          {lines.map((i) => (
            <div className="summary-row" key={i.p!.id} style={{ gap: 12 }}>
              <span className="small">{i.p!.name} <span className="muted">× {Math.min(i.line.quantity, i.p!.stock)}</span></span>
              <span className="small" style={{ whiteSpace: 'nowrap' }}>{formatKsh(i.p!.price * Math.min(i.line.quantity, i.p!.stock))}</span>
              {fitted(i) && <span className="xsmall muted" style={{ flexBasis: '100%', marginTop: -4 }}>With fitting at our workshop</span>}
            </div>
          ))}
          <hr className="rule" style={{ margin: '10px 0' }} />
          {fitting > 0 ? <>
            <div className="summary-row"><span>Parts</span><span>{formatKsh(parts)}</span></div>
            <div className="summary-row"><span>Fitting at our workshop</span><span>{formatKsh(fitting)}</span></div>
          </> : <div className="summary-row"><span>Subtotal</span><span>{formatKsh(subtotal)}</span></div>}
          <div className="summary-row"><span>{method === 'delivery' ? 'Delivery' : 'Collection'}</span><span>{method === 'delivery' ? (zone ? formatKsh(fee) : 'Choose area') : 'Free'}</span></div>
          <div className="summary-row summary-total"><span>{onCollect ? 'To pay when you collect' : 'Total payable'}</span><span>{formatKsh(subtotal + fee)}</span></div>
          {error && <div className="form-error" style={{ marginTop: 12 }} role="alert">{error}</div>}
          {touched && !valid && <div className="form-error small" style={{ marginTop: 12 }}>Please complete the highlighted fields.</div>}
          <button type="submit" className="btn btn-gold btn-block" style={{ marginTop: 16 }} disabled={busy}>
            {busy ? <><Spinner small /> Placing order…</> : onCollect ? 'Place order, pay when I collect' : `Pay ${formatKsh(subtotal + fee)} with M-Pesa`}
          </button>
          <p className="xsmall muted" style={{ marginTop: 10 }}>Prices and stock are checked again when you place the order. By ordering you agree to our <Link to="/policies/terms">terms</Link>.</p>
          {catalog.products.some((p) => p.is_demo) && <p className="xsmall muted">Cart contains demonstration products.</p>}
        </aside>
      </form>
    </>
  );
}
