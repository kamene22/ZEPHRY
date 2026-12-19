import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useStore } from '../state/store';
import { Icon, WhatsAppIcon } from '../components/Icon';
import { Crumbs, MapLink, PageHead, SocialLinks } from '../components/ui';
import { photoProps, type PhotoName } from '../lib/photos';
import { displayPhone, mapsHref, telHref } from '../lib/format';
import { waLink, waMessages } from '../lib/whatsapp';
import { useSeo } from '../lib/seo';
import { seo } from '../lib/landing';

export function About() {
  const { settings, catalog } = useStore();
  const b = settings.business;
  useSeo({ ...seo.about(), path: '/about' });
  const makes = [...catalog.manufacturers].sort((x, y) => x.sort_order - y.sort_order);
  const wa = waLink(b.whatsapp, waMessages.general());
  const offers: { photo: PhotoName; icon: string; title: string; text: string; to: string; cta: string }[] = [
    { photo: 'shop-entrance-bikes', icon: 'box', title: 'Spare parts', text: 'Parts for electric and petrol motorcycles, each linked to the models it fits.', to: '/shop', cta: 'Shop parts' },
    { photo: 'shop-brake', icon: 'wrench', title: 'Repairs & servicing', text: 'Battery, charging, motor and controller repairs, plus servicing and engine work.', to: '/repairs', cta: 'Book a repair' },
    { photo: 'shop-ev-phone', icon: 'chat', title: 'Help on WhatsApp', text: "Not sure what you need? Send a photo of the part or your motorcycle and we'll help.", to: '/contact', cta: 'Ask us' },
  ];
  return (
    <>
      <section className="photo-hero photo-hero-page about-hero">
        <img {...photoProps('shop-banner-about', '(max-width: 700px) 270vw, 100vw')} className="photo-hero-img" />
        <div className="photo-hero-shade" />
        <div className="container photo-hero-inner">
          <Crumbs items={[{ label: 'Home', to: '/' }, { label: 'About' }]} />
          <h1>Keeping Nairobi's riders moving.</h1>
          <p className="hero-sub">Spare parts and repairs for electric and petrol motorcycles, at Rehema College House in Nairobi CBD.</p>
          <div className="row" style={{ gap: 14 }}>
            <Link to="/shop" className="btn btn-gold">Shop parts</Link>
            <Link to="/repairs" className="btn btn-ghost-light"><Icon name="wrench" size={18} /> Book a repair</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head"><div><h2>What we do</h2><p>{b.about}</p></div></div>
          <div className="offer-grid">
            {offers.map((o) => (
              <Link key={o.title} to={o.to} className="svc-card">
                <span className="svc-photo"><img {...photoProps(o.photo, '(max-width: 800px) 100vw, 33vw')} loading="lazy" /></span>
                <span className="svc-body">
                  <span className="svc-icon"><Icon name={o.icon} size={22} /></span>
                  <h3>{o.title}</h3>
                  <p>{o.text}</p>
                  <span className="card-go">{o.cta}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section band-warm">
        <div className="container split">
          <div className="photo-frame">
            <img {...photoProps('shop-technician', '(max-width: 900px) 100vw, 50vw')} loading="lazy" />
          </div>
          <div>
            <hr className="gold-rule" />
            <h2>Electric first. Petrol too.</h2>
            <p className="lead">We focus on electric motorcycles, and still look after the petrol bikes that keep Nairobi moving.</p>
            {makes.length > 0 && (
              <>
                <div className="xsmall muted" style={{ textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600, marginBottom: 8 }}>Makes in our catalogue</div>
                <div className="chips" style={{ marginBottom: 22 }}>
                  {makes.map((m) => <Link key={m.id} to={`/shop?mf=${m.id}`} className="chip">{m.name}</Link>)}
                </div>
              </>
            )}
            <Link to="/motorcycles" className="btn btn-outline">Find your motorcycle</Link>
          </div>
        </div>
      </section>

      <section className="section band-navy">
        <div className="container">
          <div className="section-head"><h2>How we work</h2></div>
          <div className="features features-4">
            {[
              ['target', 'Correct fitment', 'Parts are linked to specific models, engine or motor types and years.'],
              ['list', 'Clear information', 'SKUs, part numbers, specifications and stock on every product.'],
              ['card', 'Easy ordering', 'Pay with M-Pesa, then collect in Nairobi CBD or choose delivery.'],
              ['camera', 'Real help', "Send a photo on WhatsApp if you're not sure which part you need."],
            ].map(([icon, t, d]) => (
              <div className="feature" key={t}><Icon name={icon} size={30} strokeWidth={1.4} /><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container visit">
          <div className="visit-card">
            <h2><MapLink address={b.address}>Rehema College House, ground floor.</MapLink></h2>
            <p className="lead" style={{ marginBottom: 18 }}>At the junction of University Way and Koinange Street, Nairobi CBD.</p>
            <ul className="visit-list">
              <li><Icon name="clock" size={20} /><span>{b.opening_hours}</span></li>
              <li><Icon name="phone" size={20} /><a href={telHref(b.phone)}>{displayPhone(b.phone)}</a></li>
            </ul>
            <div className="row" style={{ gap: 12 }}>
              <a className="btn btn-navy" href={mapsHref(b.address)} target="_blank" rel="noopener"><Icon name="pin" size={18} /> Get directions</a>
              <a className="btn btn-wa" href={wa} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> WhatsApp us</a>
            </div>
            <SocialLinks className="visit-social" />
          </div>
          <div className="visit-brand">
            <img src="/brand/zephyr-tai-logo.jpeg" alt="Zephyr Tai logo: Vision Drives Prosperity" />
          </div>
        </div>
      </section>
    </>
  );
}

export function Contact() {
  const { settings } = useStore();
  const b = settings.business;
  const [name, setName] = useState('');
  const [bike, setBike] = useState('');
  const [need, setNeed] = useState('');
  useSeo({ ...seo.contact(), path: '/contact' });
  const msg = `Hello Zephyr Tai, my name is ${name || '…'}.\nMotorcycle: ${bike || '…'}\nI need: ${need || '…'}\nI will send a photo of the part.`;
  return (
    <>
      <PageHead title="Contact and support" crumbs={[{ label: 'Home', to: '/' }, { label: 'Contact' }]}
        sub="The fastest way to reach us is WhatsApp. Send a photo of the part you need and we'll help identify it." />
      <div className="container two-col">
        <div className="stack" style={{ gap: 20 }}>
          <section className="panel">
            <h2>Ask us on WhatsApp</h2>
            <p className="muted">Fill this in and we'll open WhatsApp with your message ready. Then attach a photo of the part or your motorcycle.</p>
            <div className="stack">
              <div className="field"><label htmlFor="c-name">Your name</label><input id="c-name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div className="field"><label htmlFor="c-bike">Motorcycle make and model</label><input id="c-bike" className="input" placeholder="e.g. Bajaj Boxer BM150, 2019" value={bike} onChange={(e) => setBike(e.target.value)} /></div>
              <div className="field"><label htmlFor="c-need">What do you need?</label><textarea id="c-need" className="textarea" placeholder="Describe the part or problem" value={need} onChange={(e) => setNeed(e.target.value)} /></div>
              <a className="btn btn-wa" href={waLink(b.whatsapp, msg)} target="_blank" rel="noopener"><WhatsAppIcon size={18} /> Continue on WhatsApp</a>
              <p className="xsmall muted">Photos you send go to our WhatsApp chat. They are not uploaded to or stored by this website.</p>
            </div>
          </section>
          <section className="panel">
            <h2>Find us</h2>
            <div className="find-us">
              <img {...photoProps('shop-front', '160px')} loading="lazy" />
              <p><MapLink address={b.address} /><br /><span className="muted small">Look for the lit entrance on the ground floor.</span></p>
            </div>
            <a className="btn btn-outline btn-sm" href={mapsHref(b.address)} target="_blank" rel="noopener"><Icon name="pin" size={16} /> Open in Google Maps</a>
          </section>
        </div>
        <aside className="panel stack" style={{ gap: 18 }}>
          <h2>Contact details</h2>
          <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}><Icon name="pin" /><div><b>Shop & collection point</b><br /><span className="small"><MapLink address={b.address} /></span></div></div>
          <div className="row"><Icon name="phone" /><div><b>Phone</b><br /><a href={telHref(b.phone)}>{displayPhone(b.phone)}</a></div></div>
          <div className="row"><span style={{ color: '#1c8a4c' }}><WhatsAppIcon /></span><div><b>WhatsApp</b><br /><a href={waLink(b.whatsapp, waMessages.general())} target="_blank" rel="noopener">{displayPhone(b.whatsapp)}</a></div></div>
          <div className="row"><Icon name="clock" /><div><b>Opening hours</b><br /><span className="small">{b.opening_hours}</span></div></div>
          <div><b>Follow us</b><SocialLinks className="social-stack" /></div>
          <hr className="rule" style={{ margin: 0 }} />
          <Link to="/account" className="btn btn-outline">Track an order</Link>
        </aside>
      </div>
    </>
  );
}

export function Policy() {
  const { kind } = useParams();
  const { settings } = useStore();
  const b = settings.business;
  const pages: Record<string, { title: string; body: React.ReactNode }> = {
    delivery: {
      title: 'Delivery information',
      body: <>
        <p>{b.delivery_info}</p>
        <h2>Delivery areas and fees</h2>
        {settings.deliveryZones.length ? (
          <div className="table-wrap"><table className="table"><thead><tr><th>County</th><th>Area</th><th className="num">Fee</th></tr></thead>
            <tbody>{settings.deliveryZones.filter((z) => z.active).map((z) => <tr key={z.id}><td>{z.county}</td><td>{z.area}{z.notes && <div className="xsmall muted">{z.notes}</div>}</td><td className="num">KSh {z.fee.toLocaleString()}</td></tr>)}</tbody></table></div>
        ) : <p>Delivery areas will be listed here.</p>}
        <h2>Collection</h2>
        {settings.collectionLocations.map((l) => <p key={l.id}><b>{l.name}</b><br />{l.address}<br /><span className="muted">{l.instructions}</span></p>)}
      </>,
    },
    payment: {
      title: 'Payment information',
      body: <>
        <h2>Paying online with M-Pesa</h2>
        <p>At checkout we send an M-Pesa Express request to the phone number you give. Enter your M-Pesa PIN on your phone to pay. We never see your PIN.</p>
        <p>Your order is confirmed once Safaricom confirms the payment. If the request fails or you cancel it, nothing is charged and you can try again from your order page.</p>
        <h2>Paying when you collect</h2>
        <p>For collection orders you can choose <b>Pay when you collect</b> at checkout. We set the parts aside as soon as you order. Bring your order reference to the shop and pay by cash or card at the counter.</p>
        <p>Your order page shows when it is ready for collection. Questions? Call us on {displayPhone(b.phone)} or message us on WhatsApp.</p>
      </>,
    },
    returns: { title: 'Returns and refunds', body: <><p>{b.returns_policy}</p><p className="notice warn">This policy is pending confirmation by Zephyr Tai.</p></> },
    privacy: {
      title: 'Privacy policy',
      body: <>
        <p className="notice warn">Draft: to be reviewed by Zephyr Tai before launch, including for compliance with Kenya's Data Protection Act, 2019.</p>
        <h2>What we collect</h2><p>When you order we collect your name, phone number, optional email, and delivery details. If you create an account we store your login email and saved motorcycles.</p>
        <h2>How we use it</h2><p>To process and deliver your order, confirm M-Pesa payment, and contact you about your order. We do not sell your data.</p>
        <h2>Payments</h2><p>Payments are processed by Safaricom M-Pesa. We never see or store your M-Pesa PIN.</p>
        <h2>WhatsApp</h2><p>If you contact us on WhatsApp, your messages and photos are handled within WhatsApp and are not stored by this website.</p>
        <h2>Contact</h2><p>For questions about your data, call us on {displayPhone(b.phone)} or message us on WhatsApp.</p>
      </>,
    },
    terms: {
      title: 'Terms and conditions',
      body: <>
        <p className="notice warn">Draft: to be reviewed by Zephyr Tai before launch.</p>
        <h2>Orders</h2><p>An order is confirmed once M-Pesa payment has been verified. Prices are in Kenya Shillings (KSh) and are confirmed at checkout.</p>
        <h2>Fitment</h2><p>We show fitment information from our records. Where fitment is unverified, please contact us before purchase. Check part numbers against your existing part where possible.</p>
        <h2>Stock</h2><p>Stock levels are updated as orders are confirmed. If an item becomes unavailable after payment, we will contact you to arrange an alternative or refund.</p>
      </>,
    },
  };
  const page = pages[kind ?? ''] ?? { title: 'Page not found', body: <p>This page doesn't exist.</p> };
  useSeo({ title: page.title });
  return (
    <>
      <PageHead title={page.title} crumbs={[{ label: 'Home', to: '/' }, { label: page.title }]} />
      <div className="container section"><div className="prose">{page.body}</div></div>
    </>
  );
}

export function NotFound() {
  useSeo({ title: 'Page not found', noindex: true });
  return (
    <div className="container section"><div className="empty"><h3>Page not found</h3><p>The page you're looking for doesn't exist.</p><Link to="/shop" className="btn btn-navy">Shop parts</Link></div></div>
  );
}
