import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCart, useGarage, useStore } from '../state/store';
import { BikeSelector } from '../components/BikeSelector';
import { ProductCard } from '../components/ProductCard';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { Crumbs, FitTag, ProductImage, QtyInput, Spinner, StockLine } from '../components/ui';
import { bikeLabel, COMPAT_LABEL, compatibilityFor, variantInfo, variantSpec, yearRange } from '../lib/fitment';
import { formatKsh } from '../lib/format';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo, siteUrl } from '../lib/seo';
import { productJsonLd, seo } from '../lib/landing';
import { moreForModel, similarParts } from '../lib/related';
import { StockAlertForm } from '../components/StockAlertForm';
import type { Compatibility, RelationKind } from '../types';

const RELATION_TITLE: Record<RelationKind, string> = {
  similar: 'Similar components',
  alternative: 'Alternative brands',
  accessory: 'Compatible accessories',
  bought_together: 'Frequently purchased together',
};
const PANEL_CLASS: Record<Compatibility, string> = { confirmed: 'ok', possible: 'warn', not: 'bad', unknown: 'info' };

export default function ProductPage() {
  const { slug } = useParams();
  const { catalog, settings, loading, productById } = useStore();
  const { activeBike } = useGarage();
  const cart = useCart();
  const navigate = useNavigate();
  const [qty, setQty] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [checking, setChecking] = useState(false);
  const [fit, setFit] = useState(false);

  const p = catalog.products.find((x) => x.slug === slug);
  const brand = p && catalog.brands.find((b) => b.id === p.brand_id);
  const category = p && catalog.categories.find((c) => c.id === p.category_id);
  const sub = p && catalog.subcategories.find((s) => s.id === p.subcategory_id);

  useSeo({
    ...(p ? seo.product(p, brand) : { title: 'Product', description: undefined }),
    path: p ? `/parts/${p.slug}` : undefined,
    image: p?.images[0]?.url,
    jsonLd: p ? productJsonLd(p, siteUrl(), brand, category) : null,
    skip: loading,
  });

  if (loading) return <div className="container" style={{ padding: 80 }}><Spinner /></div>;
  if (!p) return (
    <div className="container section"><div className="empty"><h3>Part not found</h3><p>This product may have been removed or renamed.</p><Link to="/shop" className="btn btn-navy">Browse all parts</Link></div></div>
  );

  const compat = compatibilityFor(p, activeBike, catalog.variants);
  const bikeName = activeBike ? bikeLabel(activeBike, catalog) : undefined;
  const waHref = waLink(settings.business.whatsapp, waMessages.product(p.name, p.sku, bikeName, typeof window !== 'undefined' ? `${window.location.origin}/parts/${p.slug}` : undefined));
  const inCart = cart.lines.find((l) => l.product_id === p.id)?.quantity ?? 0;
  const maxQty = Math.max(1, p.stock - inCart);
  const canBuy = p.stock - inCart > 0;
  const fitRows = p.fitments.map((f) => ({ f, info: variantInfo(f.variant_id, catalog) })).filter((x) => x.info)
    .sort((a, b) => a.info!.manufacturer.name.localeCompare(b.info!.manufacturer.name) || a.info!.model.name.localeCompare(b.info!.model.name));
  const fitCount = fitRows.filter((r) => r.f.status !== 'incompatible').length;
  const relations = (Object.keys(RELATION_TITLE) as RelationKind[]).map((kind) => ({
    kind, items: p.relations.filter((r) => r.kind === kind).map((r) => productById(r.related_id)).filter((x): x is NonNullable<typeof x> => !!x),
  })).filter((g) => g.items.length);
  // No links set by staff: show parts of the same type that fit the same bikes, and more parts for the saved bike.
  const saved = activeBike ? variantInfo(activeBike.variant_id, catalog) : null;
  const autoGroups = relations.length ? [] : [
    { key: 'similar', title: 'Similar parts', items: similarParts(p, catalog) },
    ...(saved && compat !== 'not' ? [{ key: 'bike', title: `More parts for your ${saved.manufacturer.name} ${saved.model.name}`, items: moreForModel(p, catalog, saved.model.id) }] : []),
  ].filter((g) => g.items.length);
  const offerFit = !!p.fitting_price;
  const wantFit = offerFit && fit;

  const add = () => { cart.add(p.id, qty, offerFit ? fit : undefined); setQty(1); };
  const buyNow = () => { if (canBuy) cart.add(p.id, qty, offerFit ? fit : undefined); navigate('/checkout'); };

  return (
    <>
      <div className="container">
        <div style={{ paddingTop: 18 }}>
          <Crumbs items={[{ label: 'Home', to: '/' }, { label: 'Shop', to: '/shop' }, ...(category ? [{ label: category.name, to: `/category/${category.slug}` }] : []), { label: p.name }]} />
        </div>
        <div className="pdp">
          {/* Gallery */}
          <div>
            <div className={`gallery-main${zoom ? ' zoomed' : ''}`} onClick={() => p.images.length && setZoom(!zoom)}
              onMouseMove={(e) => { if (!zoom) return; const r = e.currentTarget.getBoundingClientRect(); const img = e.currentTarget.querySelector('img'); if (img) img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`; }}>
              <ProductImage product={p} index={imgIdx} />
              {p.is_demo && <span className="demo-flag">Demo product</span>}
            </div>
            {p.images.length > 1 && (
              <div className="thumbs">
                {p.images.map((im, i) => <button key={im.id} className={i === imgIdx ? 'on' : ''} onClick={() => { setImgIdx(i); setZoom(false); }} aria-label={`Image ${i + 1}`}><img src={im.url} alt="" /></button>)}
              </div>
            )}
            {p.images.length > 0 && (
              <p className="xsmall muted" style={{ marginTop: 8 }}>
                Tap the image to zoom.
              </p>
            )}
            <section className="facts" aria-labelledby="facts-title">
              <h2 id="facts-title">Part details</h2>
              <table className="facts-table"><tbody>
                <tr><th scope="row">Our code (SKU)</th><td>{p.sku}</td></tr>
                {p.part_number && <tr><th scope="row">Part number</th><td>{p.part_number}</td></tr>}
                {p.oem_number && <tr><th scope="row">OEM reference</th><td>{p.oem_number}</td></tr>}
                {brand && <tr><th scope="row">Brand</th><td>{brand.name}</td></tr>}
                {category && <tr><th scope="row">Category</th><td><Link to={`/category/${category.slug}`}>{category.name}</Link>{sub ? `, ${sub.name}` : ''}</td></tr>}
                {p.classification !== 'unspecified' && <tr><th scope="row">Part type</th><td>{p.classification === 'oem' ? 'OEM / Genuine' : 'Aftermarket'}</td></tr>}
                <tr><th scope="row">Fits</th><td>{fitCount ? <a href="#fitment">{fitCount} motorcycle{fitCount === 1 ? '' : 's'} listed</a> : 'Not recorded yet, ask us'}</td></tr>
              </tbody></table>
              <p className="xsmall muted">Search any of these numbers in the search bar to find matching parts.</p>
            </section>
          </div>

          {/* Info */}
          <div className="pdp-info">
            <div className="row" style={{ gap: 8, marginBottom: 10 }}>
              {brand && <span className="pcard-brand">{brand.name}</span>}
              {p.classification !== 'unspecified' && <span className="tag tag-gold">{p.classification === 'oem' ? 'OEM / Genuine' : 'Aftermarket'}</span>}
            </div>
            <h1>{p.name}</h1>
            <div className="pdp-meta">
              <span>SKU <b>{p.sku}</b></span>
              {p.part_number && <span>Part no. <b>{p.part_number}</b></span>}
              {p.oem_number && <span>OEM ref. <b>{p.oem_number}</b></span>}
              {sub && <span>{sub.name}</span>}
              {fitCount > 0 && <a href="#fitment">Fits {fitCount} motorcycle{fitCount === 1 ? '' : 's'}</a>}
            </div>
            <div className="pdp-price">{formatKsh(p.price)}</div>
            <StockLine product={p} />

            {/* Compatibility summary */}
            <div className="fit-panel" style={{ marginTop: 20 }} id="fitment-check">
              {compat ? (
                <div className={`fit-panel-head ${PANEL_CLASS[compat]}`}>
                  <FitTag status={compat} long />
                  <div className="small" style={{ flex: 1 }}>
                    for <b>{bikeName}</b>
                    {compat === 'possible' && <div className="muted">A fitment record exists but has not been verified by our team.</div>}
                    {compat === 'unknown' && <div className="muted">We don't have fitment data for this motorcycle yet.</div>}
                  </div>
                </div>
              ) : (
                <div className="fit-panel-head info"><Icon name="bike" size={20} /><div className="small"><b>Will this fit your motorcycle?</b><div className="muted">Select your bike to check compatibility.</div></div></div>
              )}
              <div className="fit-panel-body">
                {checking ? <BikeSelector compact stay submitLabel="Check fitment" onDone={() => setChecking(false)} /> : (
                  <button className="btn-text small" onClick={() => setChecking(true)}>{activeBike ? 'Check a different motorcycle' : 'Select my motorcycle'}</button>
                )}
                {compat !== 'confirmed' && (
                  <a className="fit-ask" href={waHref} target="_blank" rel="noopener"><WhatsAppIcon size={16} /> Not sure if this fits your bike? Ask us on WhatsApp</a>
                )}
              </div>
            </div>

            {p.stock <= 0 && <StockAlertForm key={p.id} product={p} />}

            <div className="buy-box">
              {offerFit && p.stock > 0 && (
                <fieldset className="fit-choice">
                  <legend>Fitting</legend>
                  <label className={!wantFit ? 'on' : ''}><input type="radio" name="fit" checked={!wantFit} onChange={() => setFit(false)} /><span><b>Part only</b><span>{formatKsh(p.price)}</span></span></label>
                  <label className={wantFit ? 'on' : ''}><input type="radio" name="fit" checked={wantFit} onChange={() => setFit(true)} /><span><b>Part and fitting at our workshop</b><span>{formatKsh(p.price + p.fitting_price!)} <small>({formatKsh(p.fitting_price!)} fitting)</small></span></span></label>
                  {wantFit && <p className="xsmall muted">Collect from our shop and bring your motorcycle. We fit it there. Call or WhatsApp to agree a time.</p>}
                </fieldset>
              )}
              <div className="row">
                <QtyInput value={Math.min(qty, maxQty)} max={maxQty} onChange={setQty} />
                {inCart > 0 && <span className="small muted">{inCart} already in your cart</span>}
              </div>
              <div className="buy-row">
                <button className="btn btn-navy" onClick={add} disabled={!canBuy}>{p.stock <= 0 ? 'Out of stock' : canBuy ? 'Add to cart' : 'All available stock in cart'}</button>
                <button className="btn btn-gold" onClick={buyNow} disabled={!canBuy && inCart === 0}>Buy now</button>
              </div>
              <a className="btn btn-outline" href={waHref} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Ask about this part on WhatsApp</a>
            </div>

            <ul className="pdp-get">
              <li><Icon name="store" size={20} /><span><b>Collect in Nairobi CBD</b><br />{settings.business.address.split(',').slice(0, 2).join(',')}. {settings.business.opening_hours}.</span></li>
              <li><Icon name="truck" size={20} /><span><b>Or have it delivered</b><br />The fee for your area is shown at checkout.</span></li>
              <li><Icon name="card" size={20} /><span><b>Pay with M-Pesa, or when you collect</b><br />M-Pesa request to your phone, or cash or card at our counter.</span></li>
            </ul>

            <div className="help-box">
              <span style={{ color: '#1c8a4c' }}><Icon name="camera" size={26} /></span>
              <div>
                <p>Not sure if this is the right part? Send us a photo and our team will help you confirm.</p>
                <a href={waHref} target="_blank" rel="noopener" className="small" style={{ fontWeight: 600 }}>Send a photo on WhatsApp</a>
              </div>
            </div>
          </div>
        </div>

        <nav className="pdp-nav" aria-label="On this page">
          <a href="#fitment">Fitment{fitRows.length ? ` (${fitRows.length})` : ''}</a>
          <a href="#details">Description and specifications</a>
          {(relations.length > 0 || autoGroups.length > 0) && <a href="#related">Related parts</a>}
        </nav>

        <section className="tabs-section" id="fitment">
          <div className="section-head"><div><h2 style={{ fontSize: '1.6rem' }}>Fits these motorcycles</h2>
            <p>“Verified” means our team has confirmed the fitment. Your bike is highlighted.</p></div></div>
          {fitRows.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Manufacturer</th><th>Model</th><th>Engine / motor</th><th>Years</th><th>Status</th></tr></thead>
                <tbody>
                  {fitRows.map(({ f, info }) => (
                    <tr key={f.variant_id} style={activeBike?.variant_id === f.variant_id ? { background: '#fbf6ea' } : undefined}>
                      <td>{info!.manufacturer.name}</td><td>{info!.model.name}</td><td>{variantSpec(info!.variant)}</td><td>{yearRange(info!.variant)}</td>
                      <td>{f.status === 'confirmed' ? <span className="tag tag-ok"><Icon name="check" size={12} strokeWidth={2} /> Verified</span>
                        : f.status === 'unverified' ? <span className="tag tag-warn">Unverified, ask us</span>
                        : <span className="tag tag-bad">Does not fit</span>}
                        {f.notes && <div className="xsmall muted">{f.notes}</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="notice">{COMPAT_LABEL.unknown}. Need help confirming fitment? <a href={waHref} target="_blank" rel="noopener">Send us a photo of your motorcycle or existing part.</a></div>
          )}
          {p.fitment_complete && fitRows.length > 0 && <p className="xsmall muted" style={{ marginTop: 8 }}>This list is complete: motorcycles not listed are not compatible.</p>}
        </section>

        {/* Details */}
        <section className="tabs-section split" id="details" style={{ alignItems: 'start' }}>
          <div>
            <h2 style={{ fontSize: '1.4rem' }}>Description</h2>
            <p style={{ whiteSpace: 'pre-line' }}>{p.description || 'No description yet.'}</p>
            {p.warranty && <p><b>Warranty:</b> {p.warranty}</p>}
            {p.is_demo && <p className="notice warn">This is a demonstration product. Details are sample data.</p>}
          </div>
          <div>
            <h2 style={{ fontSize: '1.4rem' }}>Technical specifications</h2>
            {p.specs.length ? (
              <table className="spec-table"><tbody>
                <tr><th scope="row">SKU</th><td>{p.sku}</td></tr>
                {p.specs.map((s, i) => <tr key={i}><th scope="row">{s.label}</th><td>{s.value}</td></tr>)}
              </tbody></table>
            ) : <p className="muted">Specifications not yet available. Ask us on WhatsApp.</p>}
          </div>
        </section>

        {relations.map((g, gi) => (
          <section className="tabs-section" key={g.kind} id={gi === 0 ? 'related' : undefined}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: 18 }}>{RELATION_TITLE[g.kind]}</h2>
            <div className="product-grid wide">{g.items.slice(0, 4).map((r) => <ProductCard key={r.id} product={r} />)}</div>
          </section>
        ))}
        {autoGroups.map((g, gi) => (
          <section className="tabs-section" key={g.key} id={gi === 0 ? 'related' : undefined}>
            <h2 style={{ fontSize: '1.4rem', marginBottom: 18 }}>{g.title}</h2>
            <div className="product-grid wide">{g.items.map((r) => <ProductCard key={r.id} product={r} />)}</div>
          </section>
        ))}
        <div style={{ height: 40 }} />
      </div>

      <div className="sticky-buy">
        <div style={{ flex: 1, minWidth: 0 }}><div className="price">{formatKsh(p.price)}</div><StockLine product={p} /></div>
        <a className="icon-btn" href={waHref} target="_blank" rel="noopener" aria-label="Ask on WhatsApp" style={{ color: '#1c8a4c' }}><WhatsAppIcon /></a>
        <button className="btn btn-navy" onClick={add} disabled={!canBuy}>{canBuy ? 'Add to cart' : 'Unavailable'}</button>
      </div>
    </>
  );
}
