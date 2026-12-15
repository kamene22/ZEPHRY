import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGarage, useStore } from '../state/store';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { Crumbs } from '../components/ui';
import { bikeLabel } from '../lib/fitment';
import { photoProps } from '../lib/photos';
import { REPAIR_SERVICES } from '../lib/repairs';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo, siteUrl } from '../lib/seo';
import { seo } from '../lib/landing';

const STEPS: [string, string, string][] = [
  ['chat', 'Tell us the problem', 'Send the details below on WhatsApp, with a photo or short video of the fault.'],
  ['calendar', 'Agree a time', 'Our team replies to discuss the repair and when to bring your motorcycle in.'],
  ['wrench', 'Bring your motorcycle', 'Drop it at our shop in Nairobi CBD at the agreed time.'],
];

export default function Repairs() {
  const { settings, catalog } = useStore();
  const { activeBike } = useGarage();
  const b = settings.business;
  const [service, setService] = useState('');
  const [bike, setBike] = useState(() => (activeBike ? bikeLabel(activeBike, catalog) : ''));
  const [problem, setProblem] = useState('');
  const [when, setWhen] = useState('');

  useSeo({
    ...seo.repairs(),
    path: '/repairs',
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'MotorcycleRepair', name: 'Zephyr Tai', url: `${siteUrl()}/repairs`,
      address: { '@type': 'PostalAddress', streetAddress: 'Rehema College House, Ground Floor, University Way / Koinange Street', addressLocality: 'Nairobi', addressCountry: 'KE' },
    },
  });

  const pick = (title: string) => {
    setService(title);
    document.getElementById('book')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const msg = waMessages.repair({ service, bike, problem, when });

  return (
    <>
      <section className="photo-hero photo-hero-page">
        <img {...photoProps('repair-workshop', '100vw')} className="photo-hero-img" />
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
            <h2>Book on WhatsApp</h2>
            <p className="muted">Fill this in and WhatsApp opens with your message ready. Then attach a photo or short video of the fault.</p>
            <div className="stack">
              <div className="field">
                <label htmlFor="r-service">Service</label>
                <select id="r-service" className="select" value={service} onChange={(e) => setService(e.target.value)}>
                  <option value="">Not sure, please advise</option>
                  {REPAIR_SERVICES.map((s) => <option key={s.key} value={s.title}>{s.title}</option>)}
                </select>
              </div>
              <div className="field"><label htmlFor="r-bike">Motorcycle make and model</label><input id="r-bike" className="input" placeholder="e.g. Spiro Ekon 450M1 or Bajaj Boxer BM150" value={bike} onChange={(e) => setBike(e.target.value)} /></div>
              <div className="field"><label htmlFor="r-problem">What's wrong?</label><textarea id="r-problem" className="textarea" placeholder="e.g. Won't charge, loses power on hills, brakes squeal" value={problem} onChange={(e) => setProblem(e.target.value)} /></div>
              <div className="field"><label htmlFor="r-when">Preferred day (optional)</label><input id="r-when" className="input" placeholder="e.g. Tuesday morning" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
              <a className="btn btn-wa" href={waLink(b.whatsapp, msg)} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Continue on WhatsApp</a>
              <p className="xsmall muted">Photos and videos you send go to our WhatsApp chat. They are not uploaded to or stored by this website.</p>
            </div>
          </div>
          <aside className="stack" style={{ gap: 18 }}>
            <div className="panel">
              <h3>Where to bring it</h3>
              <p className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}><Icon name="pin" /> <span>{b.address}</span></p>
              <p className="row"><Icon name="clock" /> <span>{b.opening_hours}</span></p>
              <p className="xsmall muted" style={{ margin: 0 }}>Please confirm drop-off details with our team when you book.</p>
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
