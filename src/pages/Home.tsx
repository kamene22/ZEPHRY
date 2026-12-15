import { Link } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { BikeExplorer } from '../components/BikeExplorer';
import { HomeHero } from '../components/HomeHero';
import { ProductCard } from '../components/ProductCard';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { LoadingGrid } from '../components/ui';
import { bikeLabel, variantInfo } from '../lib/fitment';
import { slides } from '../lib/photos';
import { Slideshow } from '../components/Slideshow';
import { REPAIR_SERVICES } from '../lib/repairs';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo, siteUrl } from '../lib/seo';
import { displayPhone, telHref } from '../lib/format';
import { productsForModel, seo } from '../lib/landing';
import type { Catalog, Product } from '../types';

// Photo sets for the homepage slideshows (illustrative stock photos already on the site).
const REPAIR_SLIDES: Record<string, ReturnType<typeof slides>> = {
  'ev-battery': slides('repair-ev-charging', 'cat:batteries', 'cat:ev-charging-wiring'),
  'ev-motor': slides('repair-ev-motor', 'cat:ev-motors-controllers', 'cat:electrical-components'),
  servicing: slides('repair-servicing', 'cat:braking-systems', 'cat:wheels-tyres', 'cat:suspension'),
  petrol: slides('repair-engine', 'cat:engine-parts', 'repair-workshop'),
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

  // Parts rail: what fits the saved bike, otherwise electric parts first, then the team's featured picks.
  const forBike = bike ? productsForModel(catalog, bike.model.id) : [];
  const rail = (forBike.length ? forBike : [...new Set([...electricParts(catalog), ...catalog.products.filter((p) => p.featured && !p.archived)])]).slice(0, 7);

  useSeo({
    ...seo.home(),
    path: '/',
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'AutoPartsStore', name: 'Zephyr Tai', slogan: b.tagline, url: siteUrl(),
      image: `${siteUrl()}/brand/zephyr-tai-logo.jpeg`,
      address: { '@type': 'PostalAddress', streetAddress: 'Rehema College House, Ground Floor, University Way / Koinange Street', addressLocality: 'Nairobi', addressCountry: 'KE' },
      currenciesAccepted: 'KES', paymentAccepted: 'M-Pesa',
    },
  });

  return (
    <>
      {/* 1-2 — Full-screen riding video, then the find-by-bike band */}
      <HomeHero />

      {/* 3 — The signature moment: the Ampersand, part by part */}
      <div id="explore"><BikeExplorer /></div>

      {/* 4 — Real parts and prices */}
      <section className="section band-white" style={{ paddingTop: 64 }}>
        <div className="container">
          <div className="section-head">
            <div>
              <h2>{forBike.length && bike ? `Parts for your ${bike.manufacturer.name} ${bike.model.name}` : 'Popular parts'}</h2>
              <p>{forBike.length ? 'Check the fitment badge on each part, then add to cart.' : 'Electric motorcycle parts first. Save your bike to check fitment.'}</p>
            </div>
            <Link to={forBike.length ? '/shop?fit=1' : '/shop'} className="btn btn-outline btn-sm">View all parts</Link>
          </div>
          {loading ? <LoadingGrid n={4} /> : (
            <div className="product-grid wide">
              {rail.map((p) => <ProductCard key={p.id} product={p} />)}
              <a className="help-card" href={wa(waMessages.photoHelp(myBike))} target="_blank" rel="noopener">
                <Icon name="camera" size={30} strokeWidth={1.4} />
                <b>Can't find your part?</b>
                <span>Send a photo on WhatsApp and our team will help identify it.</span>
                <span className="btn btn-wa btn-sm"><WhatsAppIcon size={16} /> Send a photo</span>
              </a>
            </div>
          )}
        </div>
      </section>

      {/* 5 — Repairs */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div><h2>Repairs and servicing</h2><p>Electric motorcycle specialists. Petrol bikes welcome too.</p></div>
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
        <section className="section band-white">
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

      {/* 6 — Visit us */}
      <section className="section visit-home" aria-labelledby="visit-title">
        <div className="container visit-grid">
          <div>
            <h2 id="visit-title">Visit us in Nairobi CBD</h2>
            <p className="visit-address">{b.address}</p>
            {!b.placeholders.includes('opening_hours') && <p className="muted">{b.opening_hours}</p>}
            <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <Link to="/contact" className="btn btn-navy">Directions and contact</Link>
              <a href={telHref(b.phone)} className="btn btn-outline">Call {displayPhone(b.phone)}</a>
            </div>
          </div>
          <a className="visit-help" href={wa(waMessages.photoHelp(myBike))} target="_blank" rel="noopener">
            <WhatsAppIcon size={28} />
            <span>
              <b>Not sure which part you need?</b>
              <span>Send a photo of the old part or your bike, with the make and model. We will tell you what fits.</span>
            </span>
            <span className="visit-help-go">Send a photo on WhatsApp</span>
          </a>
        </div>
      </section>
    </>
  );
}
