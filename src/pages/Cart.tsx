import { Link, useNavigate } from 'react-router-dom';
import { useCart, useGarage, useStore } from '../state/store';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { FitTag, PageHead, ProductImage, QtyInput } from '../components/ui';
import { bikeLabel, compatibilityFor } from '../lib/fitment';
import { formatKsh } from '../lib/format';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo } from '../lib/seo';

export function useCartView() {
  const { lines } = useCart();
  const { productById, catalog } = useStore();
  const { bikes, activeBike } = useGarage();
  const items = lines.map((l) => {
    const p = productById(l.product_id);
    const bike = bikes.find((b) => b.id === l.bike_id) ?? activeBike;
    return { line: l, p, bike, compat: p ? compatibilityFor(p, bike, catalog.variants) : null };
  });
  const valid = items.filter((i) => i.p && !i.p.archived);
  const qty = (i: (typeof items)[number]) => Math.min(i.line.quantity, i.p!.stock);
  /** A line is fitted only while the part still has a fitting price. */
  const fitted = (i: (typeof items)[number]) => !!(i.line.fit && i.p?.fitting_price);
  const parts = valid.reduce((s, i) => s + i.p!.price * qty(i), 0);
  const fitting = valid.reduce((s, i) => s + (fitted(i) ? i.p!.fitting_price! * qty(i) : 0), 0);
  const problems = items.filter((i) => !i.p || i.p.stock < i.line.quantity);
  return { items, parts, fitting, subtotal: parts + fitting, problems, fitted, needsWorkshop: valid.some(fitted) };
}

export default function Cart() {
  const cart = useCart();
  const { catalog, settings, loading } = useStore();
  const { items, parts, fitting, subtotal, problems, fitted } = useCartView();
  const navigate = useNavigate();
  useSeo({ title: 'Shopping Cart', noindex: true });

  if (!loading && !items.length) return (
    <>
      <PageHead title="Your cart" crumbs={[{ label: 'Home', to: '/' }, { label: 'Cart' }]} />
      <div className="container section"><div className="empty"><Icon name="cart" size={40} strokeWidth={1.3} /><h3>Your cart is empty</h3><p>Find parts by motorcycle or browse the full catalogue.</p>
        <div className="row" style={{ justifyContent: 'center' }}><Link to="/shop" className="btn btn-navy">Shop parts</Link><Link to="/garage" className="btn btn-outline">Find parts for my bike</Link></div></div></div>
    </>
  );

  const cartLines = items.filter((i) => i.p).map((i) => `• ${i.p!.name} (SKU ${i.p!.sku}) × ${i.line.quantity}`).join('\n');

  return (
    <>
      <PageHead title="Your cart" crumbs={[{ label: 'Home', to: '/' }, { label: 'Cart' }]} />
      <div className="container two-col">
        <section className="panel">
          {items.map(({ line, p, bike, compat }) => {
            if (!p) return (
              <div className="cart-line" key={line.product_id}>
                <div className="cart-thumb" />
                <div><b>Item no longer available</b><div className="small muted">This product has been removed from the catalogue.</div></div>
                <div className="cart-line-end"><button className="btn-text small" onClick={() => cart.remove(line.product_id)}>Remove</button></div>
              </div>
            );
            const over = line.quantity > p.stock;
            return (
              <div className="cart-line" key={p.id}>
                <Link to={`/parts/${p.slug}`} className="cart-thumb"><ProductImage product={p} /></Link>
                <div style={{ minWidth: 0 }}>
                  <Link to={`/parts/${p.slug}`} className="pcard-name" style={{ WebkitLineClamp: 3 }}>{p.name}</Link>
                  <div className="xsmall muted">SKU {p.sku} · {formatKsh(p.price)} each</div>
                  <div style={{ marginTop: 6 }}>
                    {compat ? <><FitTag status={compat} /> <span className="xsmall muted">{bike && bikeLabel(bike, catalog)}</span></> : <span className="xsmall muted">No motorcycle selected. <Link to="/garage">Check fitment</Link></span>}
                  </div>
                  {p.fitting_price ? (
                    <label className="fit-toggle">
                      <input type="checkbox" checked={!!line.fit} onChange={(e) => cart.setFit(p.id, e.target.checked)} />
                      <span>Fit it at our workshop <b>+{formatKsh(p.fitting_price)}</b>{line.quantity > 1 ? ' each' : ''}</span>
                    </label>
                  ) : null}
                  {over && <div className="form-error small" style={{ marginTop: 8, padding: '6px 10px' }}>{p.stock === 0 ? 'Now out of stock.' : `Only ${p.stock} available. Quantity will be reduced.`}</div>}
                </div>
                <div className="cart-line-end">
                  {p.stock > 0 ? <QtyInput small value={Math.min(line.quantity, p.stock)} max={p.stock} onChange={(n) => cart.setQty(p.id, n)} /> : <span />}
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: 'var(--navy)' }}>{formatKsh((p.price + (fitted({ line, p, bike, compat }) ? p.fitting_price! : 0)) * Math.min(line.quantity, p.stock))}</div>
                    <button className="btn-text xsmall" style={{ color: 'var(--bad)' }} onClick={() => cart.remove(p.id)}>Remove</button>
                  </div>
                </div>
              </div>
            );
          })}
          <div className="row" style={{ marginTop: 18, justifyContent: 'space-between' }}>
            <Link to="/shop" className="btn-text"><Icon name="back" size={16} /> Continue shopping</Link>
            <a className="small" href={waLink(settings.business.whatsapp, waMessages.cart(cartLines))} target="_blank" rel="noopener" style={{ color: '#1c8a4c', fontWeight: 600 }}><WhatsAppIcon size={16} /> Questions? Ask on WhatsApp</a>
          </div>
        </section>
        <aside className="panel summary">
          <h2>Order summary</h2>
          <div className="summary-row"><span>Parts</span><span>{formatKsh(parts)}</span></div>
          {fitting > 0 && <div className="summary-row"><span>Fitting at our workshop</span><span>{formatKsh(fitting)}</span></div>}
          <div className="summary-row muted"><span>{fitting > 0 ? 'Collection' : 'Delivery'}</span><span className="small">{fitting > 0 ? 'Free, at our shop' : 'Calculated at checkout'}</span></div>
          <div className="summary-row summary-total"><span>Total</span><span>{formatKsh(subtotal)}</span></div>
          {items.some((i) => i.compat === 'possible' || i.compat === 'unknown' || i.compat === 'not') && (
            <p className="notice warn small" style={{ marginTop: 12 }}>Some items aren't confirmed for your motorcycle. Ask us on WhatsApp before paying if unsure.</p>
          )}
          <button className="btn btn-gold btn-block" style={{ marginTop: 16 }} disabled={subtotal === 0}
            onClick={() => { problems.forEach((i) => i.p ? (i.p.stock > 0 ? cart.setQty(i.p.id, i.p.stock) : cart.remove(i.p.id)) : cart.remove(i.line.product_id)); navigate('/checkout'); }}>
            Go to checkout
          </button>
          <p className="xsmall muted" style={{ marginTop: 10, textAlign: 'center' }}>Pay with <span className="mpesa-mark">M-PESA</span>, or pay when you collect</p>
        </aside>
      </div>
    </>
  );
}
