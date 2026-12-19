import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useGarage, useStore } from '../state/store';
import { HomeHero } from '../components/HomeHero';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { LoadingGrid, MapLink, SocialLinks } from '../components/ui';
import { bikeLabel, variantInfo, variantSpec } from '../lib/fitment';
import { groupCategories } from '../lib/categoryGroups';
import { CategoryTile } from '../components/CategoryTiles';
import { photoProps, slides } from '../lib/photos';
import { Slideshow } from '../components/Slideshow';
import { ProductRail } from '../components/ProductRail';
import { REPAIR_SERVICES } from '../lib/repairs';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo, siteUrl } from '../lib/seo';
import { displayPhone, mapsHref, telHref } from '../lib/format';
import { socialLinks } from '../lib/social';
import { productsForModel, seo } from '../lib/landing';
import type { Catalog, Product } from '../types';

// Photo sets for the homepage slideshows (illustrative stock photos already on the site).
const REPAIR_SLIDES: Record<string, ReturnType<typeof slides>> = {
  'ev-battery': slides('shop-wiring', 'shop-ev-wiring', 'cat:batteries'),
  'ev-motor': slides('shop-throttle', 'shop-ev-check', 'cat:ev-motors-controllers'),
  servicing: slides('shop-brake', 'shop-wheel', 'cat:braking-systems'),
  petrol: slides('shop-technician', 'shop-floor', 'cat:engine-parts'),
};

/** Parts that fit an electric motorcycle in the catalogue (fitment record or an EV category). */
function electricParts(c: Catalog): Product[] {
  const ev = new Set(c.variants.filter((v) => v.powertrain === 'electric').map((v) => v.id));
  const evCats = new Set(c.categories.filter((x) => x.slug.startsWith('ev-')).map((x) => x.id));
  return c.products.filter((p) => !p.archived && (evCats.has(p.category_id) || p.fitments.some((f) => f.status !== 'incompatible' && ev.has(f.variant_id))));
}

export default function Home() {
  const { catalog, settings, loading } = useStore();
  const { activeBike } = useGarage();
  const b = settings.business;
  const wa = (m: string) => waLink(b.whatsapp, m);
  const bike = activeBike ? variantInfo(activeBike.variant_id, catalog) : null;
  const myBike = activeBike ? bikeLabel(activeBike, catalog) : undefined;

  // "Best sellers" only from real sales: the website's paid orders (live mode, last 90 days). Until there are
  // any, the parts staff picked (the `featured` flag, from the Odoo favourites star) show as "Picked by our team".
  const [sold, setSold] = useState<string[]>([]);
  useEffect(() => { api.bestSellers().then(setSold).catch(() => setSold([])); }, []);
  const live = (p: Product | undefined): p is Product => !!p && !p.archived;
  const bySales = sold.map((id) => catalog.products.find((p) => p.id === id)).filter(live);
  const isBest = bySales.length >= 4;
  const best = (isBest ? bySales : catalog.products.filter((p) => p.featured && live(p)).sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0))).slice(0, 8);
  // Parts rail: what fits the saved bike, otherwise parts in stock now (electric first).
  const forBike = bike ? productsForModel(catalog, bike.model.id) : [];
  const inStock = [...electricParts(catalog), ...catalog.products].filter((p) => !p.archived && p.stock > 0 && p.images.length);
  const rail = (forBike.length ? forBike : [...new Set(inStock)]).filter((p) => !best.includes(p)).slice(0, 8);
  const listed = catalog.products.filter((p) => !p.archived).length;

  useSeo({
    ...seo.home(),
    path: '/',
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'AutoPartsStore', name: 'Zephyr Tai', slogan: b.tagline, url: siteUrl(),
      image: `${siteUrl()}/brand/zephyr-tai-logo.jpeg`,
      address: { '@type': 'PostalAddress', streetAddress: 'Rehema College House, Ground Floor, University Way / Koinange Street', addressLocality: 'Nairobi', addressCountry: 'KE' },
      hasMap: mapsHref('Rehema College House, University Way and Koinange Street, Nairobi'),
      sameAs: socialLinks(b).map((l) => l.url),
      currenciesAccepted: 'KES', paymentAccepted: 'M-Pesa, Cash, Card',
    },
  });

  // Categories with parts, in the order of the bike-system groups.
  const catCount = new Map<string, number>();
  for (const p of catalog.products) if (!p.archived) catCount.set(p.category_id, (catCount.get(p.category_id) ?? 0) + 1);
  const cats = groupCategories(catalog.categories).flatMap((g) => g.categories).filter((c) => catCount.get(c.id)).slice(0, 8);

  // Motorcycles with parts listed, most parts first.
  const bikes = catalog.models.flatMap((m) => {
    const make = catalog.manufacturers.find((x) => x.id === m.manufacturer_id);
    const vs = catalog.variants.filter((v) => v.model_id === m.id);
    const n = productsForModel(catalog, m.id).length;
    const electric = vs.some((v) => v.powertrain === 'electric');
    return make && vs.length ? [{ m, make, n, electric, spec: [...new Set(vs.map((v) => variantSpec(v).replace(/^Electric,?\s*/, '')))].filter(Boolean).slice(0, 2).join(', ') }] : [];
  }).sort((a, b) => b.n - a.n || Number(b.m.popular) - Number(a.m.popular)).slice(0, 8);

  return (
    <>
      {/* 1-2: a short hero, then the motorcycle finder */}
      <HomeHero />

      {/* 3: the three things people come for */}
      <nav className="section paths-band" aria-label="What we do">
        <div className="container">
          <ul className="paths">
            <li><Link to="/shop" className="path is-shop"><Icon name="box" size={26} /><span><b>Shop parts</b><span>{listed ? `${listed} parts listed, ` : ''}with fitment for your bike. Collect or get delivery.</span></span></Link></li>
            <li><Link to="/repairs#book" className="path"><Icon name="wrench" size={26} /><span><b>Book a repair</b><span>Electric motorcycle specialists, petrol bikes welcome. Request a time online.</span></span></Link></li>
            <li><Link to="/fleet" className="path"><Icon name="truck" size={26} /><span><b>Fleet services</b><span>Servicing and parts supply for businesses running several motorcycles.</span></span></Link></li>
          </ul>
        </div>
      </nav>

      {/* 4: best sellers from website sales, or the team's picks */}
      {best.length > 0 && (
        <section className="section band-white" aria-labelledby="best-title">
          <div className="container">
            <div className="section-head">
              <div><h2 id="best-title">{isBest ? 'Best sellers' : 'Picked by our team'}</h2><p>{isBest ? 'The parts riders bought from us most in the last 90 days.' : 'Parts our team recommends, in stock now.'}</p></div>
              <Link to="/shop" className="btn btn-outline btn-sm">View all parts</Link>
            </div>
            <ProductRail products={best} label={isBest ? 'best sellers' : 'parts picked by our team'} />
          </div>
        </section>
      )}

      {/* 5: parts for the saved bike, or parts in stock now */}
      <section className={`section${best.length ? '' : ' band-white'}`} aria-labelledby="parts-title">
        <div className="container">
          <div className="section-head">
            <div>
              <h2 id="parts-title">{forBike.length && bike ? `Parts for your ${bike.manufacturer.name} ${bike.model.name}` : 'In stock now'}</h2>
              <p>{forBike.length ? 'Check the fitment status on each part, then add it to your cart.' : 'Ready to collect today. Save your bike to see what fits.'}</p>
            </div>
            <Link to={forBike.length ? '/shop?fit=1' : '/shop'} className="btn btn-outline btn-sm">View all parts</Link>
          </div>
          {loading ? <LoadingGrid n={4} /> : (
            <ProductRail products={rail} label={forBike.length ? 'parts for your bike' : 'parts in stock'} />
          )}
        </div>
      </section>

      {/* 6: shop by category */}
      <section className="section home-cats" aria-labelledby="cats-title">
        <div className="container">
          <div className="section-head">
            <div><h2 id="cats-title">Shop by category</h2><p>Parts grouped the way a mechanic thinks about the bike.</p></div>
            <Link to="/categories" className="btn btn-outline btn-sm">All categories</Link>
          </div>
          <div className="ctiles">
            {cats.map((c) => <CategoryTile key={c.id} category={c} count={catCount.get(c.id)} sizes="(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 25vw" />)}
          </div>
        </div>
      </section>

      {/* 7: shop by motorcycle */}
      {bikes.length > 0 && (
        <section className="section" aria-labelledby="bikes-title">
          <div className="container">
            <div className="section-head">
              <div><h2 id="bikes-title">Shop by motorcycle</h2><p>Choose your bike to see every part listed for it.</p></div>
              <Link to="/motorcycles" className="btn btn-outline btn-sm">All motorcycles</Link>
            </div>
            <div className="mcards">
              {bikes.map((x) => (
                <Link key={x.m.id} to={`/motorcycles/${x.make.slug}/${x.m.slug}`} className="mcard">
                  <span className={`mcard-kind${x.electric ? ' is-ev' : ''}`}><Icon name={x.electric ? 'bolt' : 'engine'} size={14} /> {x.electric ? 'Electric' : 'Petrol'}</span>
                  <span className="mcard-make">{x.make.name}</span>
                  <b className="mcard-name">{x.m.name}</b>
                  <span className="mcard-spec">{x.spec || '\u00a0'}</span>
                  <span className="card-go">{x.n ? `Shop ${x.n} parts` : 'Ask about parts'}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 6: why Zephyr Tai (only things the shop actually does) */}
      <section className="section why" aria-labelledby="why-title">
        <div className="container">
          <h2 id="why-title">Why riders shop with Zephyr Tai</h2>
          <ul className="why-grid">
            <li><Icon name="check" size={26} /><b>Fitment on every part</b><span>Each part lists the motorcycles it fits, and says when our team has verified it.</span></li>
            <li><Icon name="store" size={26} /><b>Collect or get it delivered</b><span>Pick up in Nairobi CBD, or choose delivery and see the fee for your area at checkout.</span></li>
            <li><Icon name="card" size={26} /><b>Pay your way</b><span>M-Pesa when you order, or cash or card at the counter when you collect.</span></li>
            <li><Icon name="wrench" size={26} /><b>Repairs under the same roof</b><span>Electric motorcycle specialists, with petrol bikes welcome too.</span></li>
          </ul>
        </div>
      </section>

      {/* 7: photo help on WhatsApp */}
      <section className="section photo-help-band" aria-labelledby="photo-title">
        <div className="container">
          <div className="photo-help">
            <div>
              <h2 id="photo-title">Not sure which part you need?</h2>
              <p>Send us a photo of your motorcycle or the part you are looking for. Our team will help you identify what you need.</p>
              <a className="btn btn-wa" href={wa(waMessages.photoHelp(myBike))} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Get help on WhatsApp</a>
            </div>
            <ol className="photo-steps">
              <li><b>Take a photo</b><span>Of the old part, or where it sits on the bike.</span></li>
              <li><b>Send it on WhatsApp</b><span>With your motorcycle make and model.</span></li>
              <li><b>Get the right part</b><span>We tell you what it is and whether we have it.</span></li>
            </ol>
          </div>
        </div>
      </section>

      {/* 8: repairs */}
      <section className="section band-white" aria-labelledby="repairs-title">
        <div className="container">
          <div className="section-head">
            <div><h2 id="repairs-title">Repairs and servicing</h2><p>Electric motorcycle specialists. Petrol bikes welcome too.</p></div>
            <Link to="/repairs" className="btn btn-navy btn-sm">Book a repair</Link>
          </div>
          <div className="svc-grid">
            {REPAIR_SERVICES.map((s, k) => (
              <Link key={s.key} to="/repairs#book" className="svc-card">
                <Slideshow className="svc-photo" slides={REPAIR_SLIDES[s.key] ?? slides(s.photo)} sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 25vw" offset={k * 900} />
                <span className="svc-body">
                  <span className="svc-icon"><Icon name={s.icon} size={22} /></span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  <span className="card-go">Book this repair</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials: only real, published ones */}
      {settings.testimonials.some((t) => t.published) && (
        <section className="section">
          <div className="container">
            <div className="section-head"><h2>What riders say</h2></div>
            <div className="quotes">
              {settings.testimonials.filter((t) => t.published).map((t) => (
                <blockquote className="quote" key={t.id} style={{ margin: 0 }}>
                  <p>“{t.quote}”</p>
                  <cite>{t.author}{t.context ? <span className="muted" style={{ fontWeight: 400 }}>, {t.context}</span> : null}</cite>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 9: visit */}
      <section className="section visit-home" aria-labelledby="visit-title">
        <div className="container visit-grid">
          <figure className="visit-photo">
            <img {...photoProps('shop-front', '(max-width: 900px) 100vw, 240px')} loading="lazy" />
            <figcaption>Our entrance, ground floor</figcaption>
          </figure>
          <div>
            <h2 id="visit-title">Visit Zephyr Tai</h2>
            <p className="visit-address"><MapLink address={b.address} /></p>
            <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <Link to="/contact" className="btn btn-navy">Directions and contact</Link>
              <a href={telHref(b.phone)} className="btn btn-outline">Call {displayPhone(b.phone)}</a>
            </div>
            <div className="visit-follow">
              <span>Follow us for new stock and workshop updates</span>
              <SocialLinks />
            </div>
          </div>
          <dl className="visit-facts">
            {!b.placeholders.includes('opening_hours') && <div><dt><Icon name="clock" size={18} /> Opening hours</dt><dd>{b.opening_hours}</dd></div>}
            <div><dt><Icon name="phone" size={18} /> Phone</dt><dd><a href={telHref(b.phone)}>{displayPhone(b.phone)}</a></dd></div>
            <div><dt><WhatsAppIcon size={18} /> WhatsApp</dt><dd><a href={wa(waMessages.general())} target="_blank" rel="noopener">Message us</a></dd></div>
          </dl>
        </div>
      </section>
    </>
  );
}
