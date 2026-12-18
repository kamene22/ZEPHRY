import { Link } from 'react-router-dom';
import { useStore } from '../state/store';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { Crumbs } from '../components/ui';
import { BookingForm } from '../components/BookingForm';
import { photoProps } from '../lib/photos';
import { waLink } from '../lib/whatsapp';
import { displayPhone, telHref } from '../lib/format';
import { useSeo } from '../lib/seo';
import { seo } from '../lib/landing';

// Only what the shop has said it offers fleets: servicing and repairs, and parts supply. No prices,
// turnaround times or contract terms are stated here; those are agreed with each business.
const OFFERS: [string, string, string][] = [
  ['wrench', 'Servicing and repairs', 'Routine servicing and repairs for your motorcycles, electric or petrol, at our workshop in Nairobi CBD.'],
  ['box', 'Parts supply', 'Spare parts for the bikes in your fleet, from the same stock you see in our online shop.'],
  ['bolt', 'Electric and petrol', 'Electric motorcycle specialists, with Bajaj, TVS, Honda and Yamaha petrol bikes welcome too.'],
];

export default function Fleet() {
  const { settings } = useStore();
  const b = settings.business;
  useSeo({ ...seo.fleet(), path: '/fleet' });
  const wa = waLink(b.whatsapp, 'Hello Zephyr Tai, I run a motorcycle fleet and would like to talk about servicing and parts.\nBusiness: \nNumber of motorcycles: \nMakes and models: ');

  return (
    <>
      <section className="photo-hero photo-hero-page">
        <img {...photoProps('shop-banner-fleet', '(max-width: 700px) 270vw, 100vw')} className="photo-hero-img" />
        <div className="photo-hero-shade" />
        <div className="container photo-hero-inner">
          <Crumbs items={[{ label: 'Home', to: '/' }, { label: 'Fleet services' }]} />
          <h1>Fleet servicing and parts supply.</h1>
          <p className="hero-sub">For businesses running several motorcycles: delivery, boda, rental and company fleets. Tell us about your fleet and we'll talk through what you need.</p>
          <div className="row" style={{ gap: 14 }}>
            <a href="#enquire" className="btn btn-gold">Send a fleet enquiry</a>
            <a href={wa} className="btn btn-ghost-light" target="_blank" rel="noopener"><WhatsAppIcon size={18} /> WhatsApp us</a>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head"><div><h2>What we do for fleets</h2><p>Terms are agreed with each business once we know your fleet.</p></div></div>
          <ul className="why-grid fleet-offers">
            {OFFERS.map(([icon, t, d]) => <li key={t}><Icon name={icon} size={26} /><b>{t}</b><span>{d}</span></li>)}
          </ul>
        </div>
      </section>

      <section id="enquire" className="section band-white" style={{ scrollMarginTop: 'calc(var(--header-total, 80px) + 16px)' }}>
        <div className="container two-col">
          <div className="panel">
            <h2>Tell us about your fleet</h2>
            <p className="muted">You get an enquiry reference straight away, and our team calls or WhatsApps you.</p>
            <BookingForm kind="fleet" />
          </div>
          <aside className="stack" style={{ gap: 18 }}>
            <figure className="photo-frame fleet-photo">
              <img {...photoProps('shop-floor', '(max-width: 900px) 100vw, 40vw')} loading="lazy" />
            </figure>
            <div className="panel">
              <h3>Talk to us now</h3>
              <p className="muted">Call <a href={telHref(b.phone)}>{displayPhone(b.phone)}</a>, or message us on WhatsApp.</p>
              <a className="btn btn-wa btn-sm" href={wa} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> WhatsApp us</a>
            </div>
            <div className="panel">
              <h3>Need one part now?</h3>
              <p className="muted">Shop parts by motorcycle and collect from our shop or get delivery.</p>
              <Link to="/shop" className="btn btn-navy btn-sm">Shop parts</Link>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
