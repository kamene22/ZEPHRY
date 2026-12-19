import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { Crumbs, MapLink } from '../components/ui';
import { bikeLabel } from '../lib/fitment';
import { mapsHref } from '../lib/format';
import { socialLinks } from '../lib/social';
import { photoProps } from '../lib/photos';
import { WorkshopGallery } from '../components/WorkshopGallery';
import { REPAIR_SERVICES } from '../lib/repairs';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo, siteUrl } from '../lib/seo';
import { seo } from '../lib/landing';
import { BookingForm } from '../components/BookingForm';

const STEPS: [string, string, string][] = [
  ['chat', 'Request a booking', 'Tell us the problem and when suits you. You get a booking reference straight away.'],
  ['calendar', 'We confirm a time', 'Our team calls or WhatsApps you to agree the time. Your booking page shows it once confirmed.'],
  ['wrench', 'Bring your motorcycle', 'Drop it at our shop in Nairobi CBD at the confirmed time.'],
];

export default function Repairs() {
  const { settings, catalog } = useStore();
  const { activeBike } = useGarage();
  const b = settings.business;
  const [service, setService] = useState('');
  const [bike] = useState(() => (activeBike ? bikeLabel(activeBike, catalog) : ''));

  useSeo({
    ...seo.repairs(),
    path: '/repairs',
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'MotorcycleRepair', name: 'Zephyr Tai', url: `${siteUrl()}/repairs`,
      address: { '@type': 'PostalAddress', streetAddress: 'Rehema College House, Ground Floor, University Way / Koinange Street', addressLocality: 'Nairobi', addressCountry: 'KE' },
      hasMap: mapsHref('Rehema College House, University Way and Koinange Street, Nairobi'),
      sameAs: socialLinks(b).map((l) => l.url),
    },
  });

  const pick = (title: string) => {
    setService(title);
    document.getElementById('book')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <section className="photo-hero photo-hero-page">
        <img {...photoProps('shop-banner-repairs', '(max-width: 700px) 270vw, 100vw')} className="photo-hero-img" />
        <div className="photo-hero-shade" />
        <div className="container photo-hero-inner">
          <Crumbs items={[{ label: 'Home', to: '/' }, { label: 'Repairs' }]} />
          <h1>Motorcycle repairs in Nairobi CBD.</h1>
          <p className="hero-sub">Battery, charging, motor and controller faults on electric motorcycles, plus servicing and engine repairs on petrol bikes.</p>
          <div className="row" style={{ gap: 14 }}>
            <a href="#book" className="btn btn-gold">Book a repair</a>
            <a href={waLink(b.whatsapp, waMessages.repair({ bike }))} className="btn btn-ghost-light" target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Send a photo of the fault</a>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div><h2>What we repair</h2><p>Quotes are given once our team has seen the fault.</p></div>
          </div>
          <div className="svc-grid">
            {REPAIR_SERVICES.map((s) => (
              <article key={s.key} className="svc-card">
                <div className="svc-photo"><img {...photoProps(s.photo, '(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 25vw')} loading="lazy" /></div>
                <div className="svc-body">
                  <span className="svc-icon"><Icon name={s.icon} size={22} /></span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                  <button type="button" className="btn-text" onClick={() => pick(s.title)}>Book this repair</button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section band-white">
        <div className="container">
          <div className="section-head">
            <div><h2>Inside our workshop</h2><p>Our team at work at Rehema College House, Nairobi CBD.</p></div>
          </div>
          <WorkshopGallery />
        </div>
      </section>

      <section className="section band-navy">
        <div className="container">
          <div className="section-head"><h2>How booking works</h2></div>
          <ol className="steps">
            {STEPS.map(([icon, t, d], i) => (
              <li key={t} className="step"><span className="step-n">{i + 1}</span><Icon name={icon} size={26} strokeWidth={1.5} /><h3>{t}</h3><p>{d}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <section id="book" className="section" style={{ scrollMarginTop: 'calc(var(--header-total, 80px) + 16px)' }}>
        <div className="container two-col">
          <div className="panel">
            <h2>Book a repair</h2>
            <p className="muted">Tell us about your motorcycle and when suits you. We confirm the time with you.</p>
            <BookingForm kind="repair" service={service} bike={bike} />
            <hr className="rule" style={{ margin: '20px 0 16px' }} />
            <p className="small" style={{ margin: '0 0 10px' }}>Easier to show us? Send a photo or short video of the fault on WhatsApp.</p>
            <a className="btn btn-wa btn-sm" href={waLink(b.whatsapp, waMessages.repair({ service, bike }))} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Book on WhatsApp instead</a>
          </div>
          <aside className="stack" style={{ gap: 18 }}>
            <div className="panel">
              <h3>Where to bring it</h3>
              <p className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}><Icon name="pin" /> <MapLink address={b.address} /></p>
              <p className="row"><Icon name="clock" /> <span>{b.opening_hours}</span></p>
              <p className="xsmall muted" style={{ margin: 0 }}>Please bring it at the time we confirm with you.</p>
            </div>
            <div className="panel">
              <h3>Need parts instead?</h3>
              <p className="muted">Shop parts that fit your motorcycle, or send us a photo and we'll help identify the part.</p>
              <div className="row"><Link to={activeBike ? '/shop?fit=1' : '/shop'} className="btn btn-navy btn-sm">Shop parts</Link><Link to="/garage" className="btn btn-outline btn-sm">My garage</Link></div>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
